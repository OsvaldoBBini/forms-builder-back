import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FormResponseRepository } from './formResponseRepository.js';

describe('FormResponseRepository', () => {
  const databaseGateway = {
    putIfAbsent: vi.fn(),
    get: vi.fn(),
    query: vi.fn(),
  };
  const repository = new FormResponseRepository(databaseGateway as any);

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('stores responses in a dedicated customer response partition', async () => {
    await repository.store({
      entityType: 'FORM_RESPONSE',
      companyId: 'company-123',
      customerId: 'customer-456',
      formId: 'form-789',
      responseId: 'response-123',
      companyCnpj: '12345678000195',
      noticeVersion: '2026-12',
      consentAcceptedAt: '2026-12-12T15:00:00.000Z',
      signerName: 'Paciente Teste',
      signerCpf: '12345678901',
      signerBirthDate: '23/05/2001',
      answersConfirmedAt: '2026-12-12T15:00:00.000Z',
      signedAt: '2026-12-12T15:00:00.000Z',
      operatorUserId: 'operator-123',
      snapshotKey: 'snapshot.json',
      snapshotSha256: 'hash',
      pdfKey: 'signed.pdf',
      pdfSha256: 'hash',
      signatureKey: 'signature.png',
      signatureSha256: 'hash',
    });

    expect(databaseGateway.putIfAbsent).toHaveBeenCalledWith(expect.objectContaining({
      PK: 'COMPANY#company-123#CUSTOMER#customer-456#RESPONSES',
      SK: 'RESPONSE#response-123',
    }));
  });

  it('gets a response by its customer partition and response sort key', async () => {
    const response = { responseId: 'response-123' };
    databaseGateway.get.mockResolvedValue(response);

    await expect(repository.get('company-123', 'customer-456', 'response-123')).resolves.toBe(response);
    expect(databaseGateway.get).toHaveBeenCalledWith(
      'COMPANY#company-123#CUSTOMER#customer-456#RESPONSES',
      'RESPONSE#response-123',
    );
  });

  it('queries response summaries from the customer partition without an index', async () => {
    const response = {
      PK: 'COMPANY#company-123#CUSTOMER#customer-456',
      SK: 'RESPONSE#response-123',
      responseId: 'response-123',
      formId: 'form-789',
      signedAt: '2026-12-12T15:00:00.000Z',
      signerCpf: '12345678901',
    };
    databaseGateway.query.mockResolvedValue([response]);

    await expect(repository.list('company-123', 'customer-456')).resolves.toEqual([
      { responseId: 'response-123', formId: 'form-789', signedAt: '2026-12-12T15:00:00.000Z' },
    ]);
    expect(databaseGateway.query).toHaveBeenCalledWith(
      {
        partitionKey: 'COMPANY#company-123#CUSTOMER#customer-456#RESPONSES',
        sortKey: 'RESPONSE#',
        filterType: 'begins_with',
      },
    );
  });
});
