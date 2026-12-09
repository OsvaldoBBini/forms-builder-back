import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIGatewayProxyEvent, Context } from 'aws-lambda';
import { RequestValidationError, ResourceNotFoundError } from '../../../../errors/errorManager.js';
import { handler } from './handler.js';

const { mockFileStoreGateway, mockBedrockGateway, mockAuthorizeFormAccess } = vi.hoisted(() => ({
  mockFileStoreGateway: {
    bucketName: 'test-bucket',
    getJsonFile: vi.fn(),
    storeJsonFile: vi.fn(),
    deleteFile: vi.fn(),
  },
  mockBedrockGateway: {
    analyzeResponse: vi.fn(),
  },
  mockAuthorizeFormAccess: vi.fn(),
}));

vi.mock('../../../adapters/fileStore/index.js', () => ({
  fileStoreGateway: mockFileStoreGateway,
}));

vi.mock('../../../adapters/bedrock/index.js', () => ({
  bedrockGateway: mockBedrockGateway,
}));

vi.mock('../../../utils/authorization/resourceAuthorization.js', () => ({
  authorizeFormAccess: mockAuthorizeFormAccess,
}));

describe('process responses handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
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

  it('accepts multiple answers and returns one unified analysis', async () => {
    mockFileStoreGateway.getJsonFile.mockResolvedValue({
      aiPrompt: { prompt: 'Analise as respostas em conjunto', enabled: true },
      fields: [
        {
          fieldId: 'field-1',
          label: 'Pergunta 1',
          fieldType: 'shortAnswer',
          aiAnalysis: { shouldAnalyse: true },
        },
        {
          fieldId: 'field-2',
          label: 'Pergunta 2',
          fieldType: 'longAnswer',
          aiAnalysis: { shouldAnalyse: true },
        },
      ],
    });
    mockBedrockGateway.analyzeResponse.mockResolvedValue('Analise unificada');

    const event = {
      pathParameters: { companyId: 'company-123', formId: 'form-456' },
      requestContext: {
        authorizer: { jwt: { claims: { sub: 'user-123' } } },
      },
      body: JSON.stringify({
        answers: [
          { fieldId: 'field-1', answer: 'Resposta 1' },
          { fieldId: 'field-2', answer: ['Resposta 2a', 'Resposta 2b'] },
        ],
      }),
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event, {} as Context);

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({
      data: {
        formId: 'form-456',
        result: 'Analise unificada',
      },
    });
    expect(mockBedrockGateway.analyzeResponse).toHaveBeenCalledTimes(1);
  });

  it('accepts all submitted answers without limiting the form to five fields', async () => {
    const fields = Array.from({ length: 6 }, (_, index) => ({
      fieldId: `field-${index}`,
      label: `Pergunta ${index}`,
      fieldType: 'shortAnswer',
      aiAnalysis: { shouldAnalyse: true },
    }));
    mockFileStoreGateway.getJsonFile.mockResolvedValue({
      aiPrompt: { prompt: 'Analise', enabled: true },
      fields,
    });
    mockBedrockGateway.analyzeResponse.mockResolvedValue('Analise unificada');

    const event = {
      pathParameters: { companyId: 'company-123', formId: 'form-456' },
      body: JSON.stringify({
        answers: Array.from({ length: 6 }, (_, index) => ({
          fieldId: `field-${index}`,
          answer: 'Resposta',
        })),
      }),
      requestContext: {
        authorizer: { jwt: { claims: { sub: 'user-123' } } },
      },
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event, {} as Context);

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).data.result).toBe('Analise unificada');
    expect(mockBedrockGateway.analyzeResponse).toHaveBeenCalledTimes(1);
  });

  it('does not read form data when access is denied', async () => {
    mockAuthorizeFormAccess.mockRejectedValueOnce(new ResourceNotFoundError('Resource not found'));
    const event = {
      pathParameters: { companyId: 'company-123', formId: 'form-456' },
      requestContext: {
        authorizer: { jwt: { claims: { sub: 'other-user' } } },
      },
      body: JSON.stringify({
        answers: [{ fieldId: 'field-1', answer: 'Resposta' }],
      }),
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event, {} as Context);

    expect(response.statusCode).toBe(404);
    expect(mockFileStoreGateway.getJsonFile).not.toHaveBeenCalled();
    expect(mockBedrockGateway.analyzeResponse).not.toHaveBeenCalled();
  });
});
