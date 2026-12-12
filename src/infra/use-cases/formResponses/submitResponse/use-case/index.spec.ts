import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SubmitResponseUseCase } from './index.js';

describe('SubmitResponseUseCase', () => {
  const responseRepository = {
    store: vi.fn(),
  };
  const customerRepository = {
    getCustomerByCompanyIdAndCustomerId: vi.fn(),
  };
  const fileStoreGateway = {
    bucketName: 'test-bucket',
    getJsonFile: vi.fn(),
    getObjectMetadata: vi.fn(),
    getBinaryFile: vi.fn(),
    storeBinaryFile: vi.fn(),
    storeJsonFile: vi.fn(),
    deleteFile: vi.fn(),
    createPresignedUploadUrl: vi.fn(),
  };
  const pdf = new TextEncoder().encode('%PDF-1.7\nPDF content');
  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2]);

  beforeEach(() => {
    vi.clearAllMocks();
    customerRepository.getCustomerByCompanyIdAndCustomerId.mockResolvedValue({
      companyId: 'company-123',
      customerId: 'customer-456',
    });
    fileStoreGateway.getJsonFile.mockResolvedValue({
      fields: [
        {
          fieldId: 'field-1',
          label: 'Como está se sentindo?',
          fieldType: 'shortAnswer',
          aiAnalysis: { shouldAnalyse: false },
        },
        {
          fieldId: 'signature',
          label: 'Assinatura',
          fieldType: 'signature',
          aiAnalysis: { shouldAnalyse: false },
        },
      ],
      aiPrompt: { prompt: '', enabled: false },
    });
    fileStoreGateway.getObjectMetadata.mockImplementation(async (key: string) => ({
      contentLength: key.endsWith('signed.pdf') ? pdf.byteLength : signature.byteLength,
      contentType: key.endsWith('signed.pdf') ? 'application/pdf' : 'image/png',
    }));
    fileStoreGateway.getBinaryFile.mockImplementation(async (key: string) =>
      key.endsWith('signed.pdf') ? pdf : signature);
  });

  it('stores the signed response, immutable file copies and a hashed snapshot', async () => {
    const useCase = new SubmitResponseUseCase(
      responseRepository as any,
      customerRepository as any,
      fileStoreGateway as any,
      () => new Date('2026-12-12T15:00:00.000Z'),
    );

    const result = await useCase.execute({
      companyId: 'company-123',
      customerId: 'customer-456',
      formId: 'form-789',
      responseId: '5b2bf65d-690f-41c5-862a-3ca80a5c7621',
      operatorUserId: 'operator-123',
      companyCnpj: '12345678000195',
      iaAnalysis: 'Considerações adicionais da análise',
      answers: [{ fieldId: 'field-1', answer: 'Bem' }],
      consent: {
        accepted: true,
        noticeVersion: '2026-12',
        noticeText: 'Aviso apresentado ao paciente',
      },
      signer: {
        fullName: 'Paciente Teste',
        cpf: '12345678901',
        birthDate: '23/05/2001',
      },
      answersConfirmed: true,
    });

    expect(result).toEqual({
      responseId: '5b2bf65d-690f-41c5-862a-3ca80a5c7621',
      signedAt: '2026-12-12T15:00:00.000Z',
      pdfSha256: createHash('sha256').update(pdf).digest('hex'),
      signatureSha256: createHash('sha256').update(signature).digest('hex'),
      snapshotSha256: expect.any(String),
    });
    expect(responseRepository.store).toHaveBeenCalledWith(expect.objectContaining({
      companyId: 'company-123',
      customerId: 'customer-456',
      responseId: '5b2bf65d-690f-41c5-862a-3ca80a5c7621',
      noticeVersion: '2026-12',
      signerName: 'Paciente Teste',
      signerCpf: '12345678901',
      signerBirthDate: '23/05/2001',
      companyCnpj: '12345678000195',
      signedAt: '2026-12-12T15:00:00.000Z',
      operatorUserId: 'operator-123',
      pdfSha256: result.pdfSha256,
      signatureSha256: result.signatureSha256,
      snapshotSha256: result.snapshotSha256,
    }));
    const storedRecord = responseRepository.store.mock.calls[0]?.[0];
    expect(storedRecord).toBeDefined();
    expect(storedRecord).not.toHaveProperty('answers');
    expect(fileStoreGateway.storeBinaryFile).toHaveBeenCalledTimes(2);

    const snapshotCall = fileStoreGateway.storeJsonFile.mock.calls[0];
    expect(snapshotCall).toBeDefined();
    if (!snapshotCall) throw new Error('Expected the response snapshot to be stored');
    const [snapshotKey, snapshotContent] = snapshotCall;
    expect(snapshotKey).toContain('/final/');
    expect(JSON.parse(snapshotContent)).toMatchObject({
      form: [
        { fieldId: 'field-1', label: 'Como está se sentindo?' },
        { fieldId: 'signature', label: 'Assinatura' },
      ],
      answers: [{ fieldId: 'field-1', answer: 'Bem' }],
      iaAnalysis: 'Considerações adicionais da análise',
      companyCnpj: '12345678000195',
      consent: { accepted: true, noticeVersion: '2026-12' },
      signer: {
        fullName: 'Paciente Teste',
        cpf: '12345678901',
        birthDate: '23/05/2001',
        answersConfirmed: true,
        signedAt: '2026-12-12T15:00:00.000Z',
      },
    });
    expect(result.snapshotSha256).toBe(createHash('sha256').update(snapshotContent).digest('hex'));
  });

  it('rejects answers for fields that are not in the form', async () => {
    const useCase = new SubmitResponseUseCase(
      responseRepository as any,
      customerRepository as any,
      fileStoreGateway as any,
    );

    await expect(useCase.execute({
      companyId: 'company-123',
      customerId: 'customer-456',
      formId: 'form-789',
      responseId: '5b2bf65d-690f-41c5-862a-3ca80a5c7621',
      operatorUserId: 'operator-123',
      companyCnpj: '12345678000195',
      iaAnalysis: '',
      answers: [{ fieldId: 'unknown-field', answer: 'Bem' }],
      consent: { accepted: true, noticeVersion: '2026-12', noticeText: 'Aviso' },
      signer: {
        fullName: 'Paciente Teste',
        cpf: '12345678901',
        birthDate: '23/05/2001',
      },
      answersConfirmed: true,
    })).rejects.toThrow('One or more fieldIds do not belong to this form');

    expect(responseRepository.store).not.toHaveBeenCalled();
    expect(fileStoreGateway.storeJsonFile).not.toHaveBeenCalled();
  });

  it('rejects answers that do not match the field type and configured options', async () => {
    fileStoreGateway.getJsonFile.mockResolvedValue({
      fields: [{
        fieldId: 'field-1',
        label: 'Selecione uma opção',
        fieldType: 'radioSelection',
        options: [{ value: 'yes', index: '0' }],
        aiAnalysis: { shouldAnalyse: false },
      }],
      aiPrompt: { prompt: '', enabled: false },
    });
    const useCase = new SubmitResponseUseCase(
      responseRepository as any,
      customerRepository as any,
      fileStoreGateway as any,
    );

    await expect(useCase.execute({
      companyId: 'company-123',
      customerId: 'customer-456',
      formId: 'form-789',
      responseId: '5b2bf65d-690f-41c5-862a-3ca80a5c7621',
      operatorUserId: 'operator-123',
      companyCnpj: '12345678000195',
      iaAnalysis: '',
      answers: [{ fieldId: 'field-1', answer: 'no' }],
      consent: { accepted: true, noticeVersion: '2026-12', noticeText: 'Aviso' },
      signer: {
        fullName: 'Paciente Teste',
        cpf: '12345678901',
        birthDate: '23/05/2001',
      },
      answersConfirmed: true,
    })).rejects.toThrow('Answer for field field-1 must be one of its options');

    expect(responseRepository.store).not.toHaveBeenCalled();
    expect(fileStoreGateway.storeJsonFile).not.toHaveBeenCalled();
  });

  it('accepts text, single-choice and multiple-choice answers in their expected formats', async () => {
    fileStoreGateway.getJsonFile.mockResolvedValue({
      fields: [
        {
          fieldId: 'text-field',
          label: 'Descreva',
          fieldType: 'longAnswer',
          aiAnalysis: { shouldAnalyse: false },
        },
        {
          fieldId: 'single-field',
          label: 'Selecione uma opção',
          fieldType: 'radioSelection',
          options: [{ value: 'yes', index: '0' }],
          aiAnalysis: { shouldAnalyse: false },
        },
        {
          fieldId: 'multiple-field',
          label: 'Selecione sintomas',
          fieldType: 'checkbox',
          options: [
            { value: 'fever', index: '0' },
            { value: 'cough', index: '1' },
          ],
          aiAnalysis: { shouldAnalyse: false },
        },
      ],
      aiPrompt: { prompt: '', enabled: false },
    });
    const useCase = new SubmitResponseUseCase(
      responseRepository as any,
      customerRepository as any,
      fileStoreGateway as any,
    );

    await useCase.execute({
      companyId: 'company-123',
      customerId: 'customer-456',
      formId: 'form-789',
      responseId: '5b2bf65d-690f-41c5-862a-3ca80a5c7621',
      operatorUserId: 'operator-123',
      companyCnpj: '12345678000195',
      iaAnalysis: '',
      answers: [
        { fieldId: 'text-field', answer: 'Sintomas começaram ontem.' },
        { fieldId: 'single-field', answer: 'yes' },
        { fieldId: 'multiple-field', answer: ['fever', 'cough'] },
      ],
      consent: { accepted: true, noticeVersion: '2026-12', noticeText: 'Aviso' },
      signer: {
        fullName: 'Paciente Teste',
        cpf: '12345678901',
        birthDate: '23/05/2001',
      },
      answersConfirmed: true,
    });

    expect(responseRepository.store).toHaveBeenCalledOnce();
  });

  it('stores a response without consent or signature when the form has no signature field', async () => {
    fileStoreGateway.getJsonFile.mockResolvedValue({
      fields: [{
        fieldId: 'field-1',
        label: 'Como está se sentindo?',
        fieldType: 'shortAnswer',
        aiAnalysis: { shouldAnalyse: false },
      }],
      aiPrompt: { prompt: '', enabled: false },
    });
    const useCase = new SubmitResponseUseCase(
      responseRepository as any,
      customerRepository as any,
      fileStoreGateway as any,
      () => new Date('2026-12-12T15:00:00.000Z'),
    );

    const result = await useCase.execute({
      companyId: 'company-123',
      customerId: 'customer-456',
      formId: 'form-789',
      responseId: '5b2bf65d-690f-41c5-862a-3ca80a5c7621',
      operatorUserId: 'operator-123',
      iaAnalysis: '',
      answers: [{ fieldId: 'field-1', answer: 'Bem' }],
    });

    expect(result).not.toHaveProperty('signatureSha256');
    expect(fileStoreGateway.getObjectMetadata).toHaveBeenCalledOnce();
    expect(fileStoreGateway.getObjectMetadata).toHaveBeenCalledWith(
      expect.stringMatching(/\/signed\.pdf$/),
    );
    expect(fileStoreGateway.storeBinaryFile).toHaveBeenCalledOnce();
    const storedRecord = responseRepository.store.mock.calls[0]?.[0];
    expect(storedRecord).not.toHaveProperty('signatureKey');
    expect(storedRecord).not.toHaveProperty('consentAcceptedAt');
    expect(storedRecord).not.toHaveProperty('signerName');

    const snapshotCall = fileStoreGateway.storeJsonFile.mock.calls[0];
    expect(snapshotCall).toBeDefined();
    if (!snapshotCall) throw new Error('Expected the response snapshot to be stored');
    const snapshot = JSON.parse(snapshotCall[1]);
    expect(snapshot).not.toHaveProperty('consent');
    expect(snapshot).not.toHaveProperty('signer');
    expect(snapshot.files).not.toHaveProperty('signatureKey');
  });
});
