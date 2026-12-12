import { describe, expect, it, vi } from 'vitest';
import { ResourceNotFoundError } from '../../../../../errors/errorManager.js';
import { GetFormResponseUseCase } from './index.js';

describe('GetFormResponseUseCase', () => {
  it('returns a display DTO without DynamoDB or S3 storage keys', async () => {
    const response = {
      responseId: 'response-123',
      snapshotKey: 'responses/customer/response/final/snapshot.json',
      snapshotSha256: 'snapshot-hash',
    };
    const snapshot = {
      companyId: 'company-123',
      customerId: 'customer-456',
      formId: 'form-789',
      responseId: 'response-123',
      form: [{ fieldId: 'q1', label: 'Pergunta', fieldType: 'shortAnswer' }],
      answers: [{ fieldId: 'q1', answer: 'answer' }],
      iaAnalysis: 'Considerações adicionais',
      companyCnpj: '12345678000195',
      consent: {
        noticeVersion: '2026-12',
        noticeText: 'Aviso aceito',
        accepted: true,
        acceptedAt: '2026-12-12T14:55:00.000Z',
      },
      signer: {
        fullName: 'Paciente Teste',
        cpf: '12345678901',
        birthDate: '23/05/2001',
        answersConfirmed: true,
        answersConfirmedAt: '2026-12-12T14:56:00.000Z',
        signedAt: '2026-12-12T15:00:00.000Z',
        operatorUserId: 'operator-123',
      },
      files: {
        pdfKey: 'private/path/signed.pdf',
        pdfSha256: 'pdf-hash',
        signatureKey: 'private/path/signature.png',
        signatureSha256: 'signature-hash',
      },
    };
    const responseRepository = { get: vi.fn().mockResolvedValue(response) };
    const fileStoreGateway = { getJsonFile: vi.fn().mockResolvedValue(snapshot) };
    const useCase = new GetFormResponseUseCase(responseRepository as any, fileStoreGateway as any);

    await expect(useCase.execute({
      companyId: 'company-123',
      customerId: 'customer-456',
      responseId: 'response-123',
    })).resolves.toEqual({
      responseId: 'response-123',
      formId: 'form-789',
      companyCnpj: '12345678000195',
      fields: snapshot.form,
      answers: snapshot.answers,
      iaAnalysis: 'Considerações adicionais',
      consent: snapshot.consent,
      signer: {
        fullName: 'Paciente Teste',
        cpf: '12345678901',
        birthDate: '23/05/2001',
        answersConfirmed: true,
        answersConfirmedAt: '2026-12-12T14:56:00.000Z',
        operatorUserId: 'operator-123',
      },
      signedAt: '2026-12-12T15:00:00.000Z',
      files: { pdfSha256: 'pdf-hash', signatureSha256: 'signature-hash' },
      snapshotSha256: 'snapshot-hash',
    });
    expect(responseRepository.get).toHaveBeenCalledWith('company-123', 'customer-456', 'response-123');
    expect(fileStoreGateway.getJsonFile).toHaveBeenCalledWith(response.snapshotKey);
  });

  it('returns not found when the response does not exist', async () => {
    const responseRepository = { get: vi.fn().mockResolvedValue(null) };
    const fileStoreGateway = { getJsonFile: vi.fn() };
    const useCase = new GetFormResponseUseCase(responseRepository as any, fileStoreGateway as any);

    await expect(useCase.execute({
      companyId: 'company-123',
      customerId: 'customer-456',
      responseId: 'response-123',
    })).rejects.toBeInstanceOf(ResourceNotFoundError);
    expect(fileStoreGateway.getJsonFile).not.toHaveBeenCalled();
  });

  it('returns response metadata without consent or signer information for unsigned forms', async () => {
    const response = {
      responseId: 'response-123',
      snapshotKey: 'responses/customer/response/final/snapshot.json',
      snapshotSha256: 'snapshot-hash',
      signedAt: '2026-12-12T15:00:00.000Z',
    };
    const snapshot = {
      responseId: 'response-123',
      formId: 'form-789',
      form: [{ fieldId: 'q1', label: 'Pergunta', fieldType: 'shortAnswer' }],
      answers: [{ fieldId: 'q1', answer: 'answer' }],
      iaAnalysis: '',
      files: { pdfKey: 'private/path/response.pdf', pdfSha256: 'pdf-hash' },
    };
    const responseRepository = { get: vi.fn().mockResolvedValue(response) };
    const fileStoreGateway = { getJsonFile: vi.fn().mockResolvedValue(snapshot) };
    const useCase = new GetFormResponseUseCase(responseRepository as any, fileStoreGateway as any);

    await expect(useCase.execute({
      companyId: 'company-123',
      customerId: 'customer-456',
      responseId: 'response-123',
    })).resolves.toEqual({
      responseId: 'response-123',
      formId: 'form-789',
      fields: snapshot.form,
      answers: snapshot.answers,
      iaAnalysis: '',
      signedAt: '2026-12-12T15:00:00.000Z',
      files: { pdfSha256: 'pdf-hash' },
      snapshotSha256: 'snapshot-hash',
    });
  });
});
