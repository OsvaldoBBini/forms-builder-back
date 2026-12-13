import { describe, expect, it, vi } from 'vitest';
import { DeleteCustomerDataUseCase } from './index.js';

describe('DeleteCustomerDataUseCase', () => {
  it('deletes response records and their S3 files', async () => {
    const responseRepository = {
      listRecords: vi.fn().mockResolvedValue([
        {
          companyId: 'company-123',
          customerId: 'customer-456',
          formId: 'form-789',
          responseId: 'response-1',
          snapshotKey: 'test-bucket/responses/company-123/customer-456/form-789/response-1/final/snapshot.json',
          pdfKey: 'test-bucket/responses/company-123/customer-456/form-789/response-1/final/signed.pdf',
          signatureKey: 'test-bucket/responses/company-123/customer-456/form-789/response-1/final/signature.png',
        },
      ]),
      delete: vi.fn().mockResolvedValue(undefined),
    };
    const fileStoreGateway = {
      bucketName: 'test-bucket',
      deleteFile: vi.fn().mockResolvedValue(undefined),
    };
    const useCase = new DeleteCustomerDataUseCase(
      responseRepository as any,
      fileStoreGateway as any,
    );

    await useCase.execute('company-123', 'customer-456');

    expect(fileStoreGateway.deleteFile).toHaveBeenCalledWith(
      'test-bucket/responses/company-123/customer-456/form-789/response-1/final/snapshot.json',
    );
    expect(fileStoreGateway.deleteFile).toHaveBeenCalledWith(
      'test-bucket/responses/company-123/customer-456/form-789/response-1/final/signed.pdf',
    );
    expect(responseRepository.delete).toHaveBeenCalledWith(
      'company-123',
      'customer-456',
      'response-1',
    );
  });
});
