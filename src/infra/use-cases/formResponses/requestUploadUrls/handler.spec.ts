import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIGatewayProxyEvent, Context } from 'aws-lambda';
import { RequestValidationError } from '../../../../errors/errorManager.js';
import { handler } from './handler.js';

const {
  mockDatabaseGateway,
  mockPresignedUploadGateway,
  mockAuthorizeFormAccess,
} = vi.hoisted(() => ({
  mockDatabaseGateway: {
    get: vi.fn(),
  },
  mockPresignedUploadGateway: {
    bucketName: 'test-bucket',
    getJsonFile: vi.fn(),
    createPresignedUploadUrl: vi.fn(),
  },
  mockAuthorizeFormAccess: vi.fn(),
}));

vi.mock('../../../adapters/database/index.js', () => ({
  databaseGateway: mockDatabaseGateway,
}));

vi.mock('../../../adapters/fileStore/index.js', () => ({
  formResponseFileStoreGateway: mockPresignedUploadGateway,
}));

vi.mock('../../../utils/authorization/resourceAuthorization.js', () => ({
  authorizeFormAccess: mockAuthorizeFormAccess,
}));

describe('request response upload URLs handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthorizeFormAccess.mockImplementation(async (
      _event: unknown,
      companyId: string | undefined,
      formId: string | undefined,
    ) => {
      if (!companyId) throw new RequestValidationError('companyId is required');
      if (!formId) throw new RequestValidationError('formId is required');
      return { companyId, formId };
    });
    mockDatabaseGateway.get.mockResolvedValue({
      companyId: 'company-123',
      customerId: 'customer-456',
    });
    mockPresignedUploadGateway.getJsonFile.mockResolvedValue({
      fields: [{
        fieldId: 'signature',
        label: 'Assinatura',
        fieldType: 'signature',
        aiAnalysis: { shouldAnalyse: false },
      }],
      aiPrompt: { prompt: '', enabled: false },
    });
    mockPresignedUploadGateway.createPresignedUploadUrl
      .mockResolvedValueOnce('https://s3.test/pdf')
      .mockResolvedValueOnce('https://s3.test/signature');
  });

  it('authorizes the form and returns upload URLs for the customer', async () => {
    const event = {
      pathParameters: {
        companyId: 'company-123',
        customerId: 'customer-456',
        formId: 'form-789',
      },
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event, {} as Context);

    expect(response.statusCode).toBe(201);
    expect(JSON.parse(response.body).data.uploads.pdf.url).toBe('https://s3.test/pdf');
    expect(mockAuthorizeFormAccess).toHaveBeenCalledWith(event, 'company-123', 'form-789');
    expect(mockDatabaseGateway.get).toHaveBeenCalledWith(
      'COMPANY#company-123#CUSTOMERS',
      'CUSTOMER#customer-456',
    );
    expect(JSON.parse(response.body).data.uploads.signature.url).toBe('https://s3.test/signature');
  });

  it('returns a validation error when customerId is missing', async () => {
    const event = {
      pathParameters: { companyId: 'company-123', formId: 'form-789' },
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event, {} as Context);

    expect(response.statusCode).toBe(422);
    expect(JSON.parse(response.body).data.message.properties.customerId.errors).toHaveLength(1);
    expect(mockPresignedUploadGateway.createPresignedUploadUrl).not.toHaveBeenCalled();
  });
});
