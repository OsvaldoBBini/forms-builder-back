import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { RequestValidationError } from '../../../../errors/errorManager.js';
import { handler } from './handler.js';

const { mockFileStoreGateway, mockAuthorizeFormAccess } = vi.hoisted(() => ({
  mockFileStoreGateway: {
    bucketName: 'test-bucket',
    getJsonFile: vi.fn(),
    storeJsonFile: vi.fn(),
    deleteFile: vi.fn(),
  },
  mockAuthorizeFormAccess: vi.fn(),
}));

vi.mock('../../../adapters/fileStore', () => ({
  fileStoreGateway: mockFileStoreGateway,
}));

vi.mock('../../../utils/authorization/resourceAuthorization.js', () => ({
  authorizeFormAccess: mockAuthorizeFormAccess,
}));

describe('getFields handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFileStoreGateway.getJsonFile.mockReset();
    mockAuthorizeFormAccess.mockImplementation(async (
      _event: unknown,
      companyId: string | undefined,
      formId: string | undefined,
    ) => {
      if (!companyId) {
        throw new RequestValidationError('companyId is required');
      }
      if (!formId) {
        throw new RequestValidationError('formId is required');
      }
      return { companyId, formId };
    });
  });

  it('should return form fields successfully', async () => {
    const event = {
      pathParameters: {
        companyId: 'company-123',
        formId: 'form-456',
      }
    } as unknown as APIGatewayProxyEvent;

    const mockFormContent = {
      aiPrompt: { prompt: 'Analise as respostas', enabled: true },
      fields: [
        {
          fieldId: 'field-1',
          label: 'Nome completo',
          fieldType: 'shortAnswer',
          aiAnalysis: {
            shouldAnalyse: false,
          },
        },
      ],
    };

    mockFileStoreGateway.getJsonFile.mockResolvedValueOnce(mockFormContent);

    const response = await handler(event);
    const responseBody = JSON.parse(response.body);

    expect(response.statusCode).toBe(200);
    expect(responseBody.data).toEqual(mockFormContent);
    expect(mockFileStoreGateway.getJsonFile).toHaveBeenCalledWith(
      'test-bucket/company-123/fields/form-456/fields.json'
    );
  });

  it('should return a validation error when companyId is missing', async () => {
    const event = {
      pathParameters: {
        formId: 'form-456',
      }
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event);

    expect(response.statusCode).toBe(422);
    expect(JSON.parse(response.body).data.message).toBe('companyId is required');
  });

  it('should return a validation error when formId is missing', async () => {
    const event = {
      pathParameters: {
        companyId: 'company-123',
      }
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event);
    const responseBody = JSON.parse(response.body);

    expect(response.statusCode).toBe(422);
    expect(responseBody.data.message).toBe('formId is required');
  });
});
