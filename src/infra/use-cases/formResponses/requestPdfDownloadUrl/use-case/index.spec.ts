import { describe, expect, it, vi } from 'vitest';
import { ResourceNotFoundError } from '../../../../../errors/errorManager.js';
import { RequestPdfDownloadUrlUseCase } from './index.js';

describe('RequestPdfDownloadUrlUseCase', () => {
  it('creates a short-lived URL for the saved PDF', async () => {
    const responseRepository = {
      get: vi.fn().mockResolvedValue({ pdfKey: 'responses/customer/response/final/signed.pdf' }),
    };
    const fileStoreGateway = {
      getObjectMetadata: vi.fn().mockResolvedValue({
        contentLength: 100,
        contentType: 'application/pdf',
      }),
      createPresignedDownloadUrl: vi.fn().mockResolvedValue('https://signed-download-url'),
    };
    const useCase = new RequestPdfDownloadUrlUseCase(responseRepository as any, fileStoreGateway as any);

    await expect(useCase.execute({
      companyId: 'company-123',
      customerId: 'customer-456',
      responseId: 'response-123',
    })).resolves.toEqual({ url: 'https://signed-download-url', expiresIn: 300 });
    expect(fileStoreGateway.createPresignedDownloadUrl).toHaveBeenCalledWith(
      'responses/customer/response/final/signed.pdf',
      300,
    );
  });

  it('does not create a download URL if the PDF is missing', async () => {
    const responseRepository = {
      get: vi.fn().mockResolvedValue({ pdfKey: 'responses/customer/response/final/signed.pdf' }),
    };
    const fileStoreGateway = {
      getObjectMetadata: vi.fn().mockResolvedValue(null),
      createPresignedDownloadUrl: vi.fn(),
    };
    const useCase = new RequestPdfDownloadUrlUseCase(responseRepository as any, fileStoreGateway as any);

    await expect(useCase.execute({
      companyId: 'company-123',
      customerId: 'customer-456',
      responseId: 'response-123',
    })).rejects.toBeInstanceOf(ResourceNotFoundError);
    expect(fileStoreGateway.createPresignedDownloadUrl).not.toHaveBeenCalled();
  });
});
