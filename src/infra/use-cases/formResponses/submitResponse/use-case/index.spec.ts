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
      fields: [{
        fieldId: 'field-1',
        label: 'Como está se sentindo?',
        fieldType: 'shortAnswer',
        aiAnalysis: { shouldAnalyse: false },
      }],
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
      answers: [{ fieldId: 'field-1', answer: 'Bem' }],
      consent: {
        accepted: true,
        noticeVersion: '2026-12',
        noticeText: 'Aviso apresentado ao paciente',
      },
      signer: {
        fullName: 'Paciente Teste',
        cpf: '12345678901',
        birthDate: '1990-01-01',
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
      PK: 'COMPANY#company-123#CUSTOMER#customer-456',
      SK: 'RESPONSE#5b2bf65d-690f-41c5-862a-3ca80a5c7621',
      answers: [{ fieldId: 'field-1', answer: 'Bem' }],
      noticeVersion: '2026-12',
      signerName: 'Paciente Teste',
      signerCpf: '12345678901',
      signerBirthDate: '1990-01-01',
      companyCnpj: '12345678000195',
      signedAt: '2026-12-12T15:00:00.000Z',
      operatorUserId: 'operator-123',
      pdfSha256: result.pdfSha256,
      signatureSha256: result.signatureSha256,
      snapshotSha256: result.snapshotSha256,
    }));
    expect(fileStoreGateway.storeBinaryFile).toHaveBeenCalledTimes(2);

    const snapshotCall = fileStoreGateway.storeJsonFile.mock.calls[0];
    expect(snapshotCall).toBeDefined();
    if (!snapshotCall) throw new Error('Expected the response snapshot to be stored');
    const [snapshotKey, snapshotContent] = snapshotCall;
    expect(snapshotKey).toContain('/final/');
    expect(JSON.parse(snapshotContent)).toMatchObject({
      form: [{ fieldId: 'field-1', label: 'Como está se sentindo?' }],
      answers: [{ fieldId: 'field-1', answer: 'Bem' }],
      companyCnpj: '12345678000195',
      consent: { accepted: true, noticeVersion: '2026-12' },
      signer: {
        fullName: 'Paciente Teste',
        cpf: '12345678901',
        birthDate: '1990-01-01',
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
      answers: [{ fieldId: 'unknown-field', answer: 'Bem' }],
      consent: { accepted: true, noticeVersion: '2026-12', noticeText: 'Aviso' },
      signer: {
        fullName: 'Paciente Teste',
        cpf: '12345678901',
        birthDate: '1990-01-01',
      },
      answersConfirmed: true,
    })).rejects.toThrow('One or more fieldIds do not belong to this form');

    expect(responseRepository.store).not.toHaveBeenCalled();
    expect(fileStoreGateway.storeJsonFile).not.toHaveBeenCalled();
  });
});
