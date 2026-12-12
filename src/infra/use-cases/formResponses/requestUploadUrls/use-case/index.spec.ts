import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RequestUploadUrlsUseCase } from './index.js';

describe('RequestUploadUrlsUseCase', () => {
  const fileStoreGateway = {
    bucketName: 'test-bucket',
    getJsonFile: vi.fn(),
    createPresignedUploadUrl: vi.fn(),
  };
  const customerRepository = {
    getCustomerByCompanyIdAndCustomerId: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
    customerRepository.getCustomerByCompanyIdAndCustomerId.mockResolvedValue({
      companyId: 'company-123',
      customerId: 'customer-456',
    });
    fileStoreGateway.getJsonFile.mockResolvedValue({
      fields: [{
        fieldId: 'signature',
        label: 'Assinatura',
        fieldType: 'signature',
        aiAnalysis: { shouldAnalyse: false },
      }],
      aiPrompt: { prompt: '', enabled: false },
    });
  });

  it('creates presigned upload URLs for the PDF and signature', async () => {
    customerRepository.getCustomerByCompanyIdAndCustomerId.mockResolvedValue({
      companyId: 'company-123',
      customerId: 'customer-456',
    });
    fileStoreGateway.createPresignedUploadUrl
      .mockResolvedValueOnce('https://s3.test/pdf')
      .mockResolvedValueOnce('https://s3.test/signature');

    const useCase = new RequestUploadUrlsUseCase(
      fileStoreGateway as any,
      customerRepository as any,
    );

    const result = await useCase.execute({
      companyId: 'company-123',
      customerId: 'customer-456',
      formId: 'form-789',
    });

    expect(result).toEqual({
      responseId: expect.any(String),
      expiresIn: 300,
      uploads: {
        pdf: { url: 'https://s3.test/pdf', contentType: 'application/pdf' },
        signature: { url: 'https://s3.test/signature', contentType: 'image/png' },
      },
    });
    expect(fileStoreGateway.createPresignedUploadUrl).toHaveBeenNthCalledWith(
      1,
      expect.stringMatching(/^test-bucket\/responses\/company-123\/customer-456\/form-789\/.+\/signed\.pdf$/),
      'application/pdf',
      300,
    );
    expect(fileStoreGateway.createPresignedUploadUrl).toHaveBeenNthCalledWith(
      2,
      expect.stringMatching(/^test-bucket\/responses\/company-123\/customer-456\/form-789\/.+\/signature\.png$/),
      'image/png',
      300,
    );
  });

  it('does not create upload URLs for a customer outside the company', async () => {
    customerRepository.getCustomerByCompanyIdAndCustomerId.mockResolvedValue(null);

    const useCase = new RequestUploadUrlsUseCase(
      fileStoreGateway as any,
      customerRepository as any,
    );

    await expect(useCase.execute({
      companyId: 'company-123',
      customerId: 'customer-456',
      formId: 'form-789',
    })).rejects.toThrow('Customer not found');
    expect(fileStoreGateway.createPresignedUploadUrl).not.toHaveBeenCalled();
  });

  it('only creates a PDF upload URL when the form has no signature field', async () => {
    fileStoreGateway.getJsonFile.mockResolvedValue({
      fields: [{
        fieldId: 'question',
        label: 'Pergunta',
        fieldType: 'shortAnswer',
        aiAnalysis: { shouldAnalyse: false },
      }],
      aiPrompt: { prompt: '', enabled: false },
    });
    fileStoreGateway.createPresignedUploadUrl.mockResolvedValue('https://s3.test/pdf');

    const useCase = new RequestUploadUrlsUseCase(
      fileStoreGateway as any,
      customerRepository as any,
    );

    const result = await useCase.execute({
      companyId: 'company-123',
      customerId: 'customer-456',
      formId: 'form-789',
    });

    expect(result.uploads).toEqual({
      pdf: { url: 'https://s3.test/pdf', contentType: 'application/pdf' },
    });
    expect(fileStoreGateway.createPresignedUploadUrl).toHaveBeenCalledOnce();
  });
});
