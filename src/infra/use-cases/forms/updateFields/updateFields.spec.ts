import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { handler } from './handler.js';

const { mockFileStoreGateway } = vi.hoisted(() => ({
  mockFileStoreGateway: {
    bucketName: 'test-bucket',
    getJsonFile: vi.fn(),
    storeJsonFile: vi.fn(),
    deleteFile: vi.fn(),
  },
}));

vi.mock('../../../adapters/fileStore', () => ({
  fileStoreGateway: mockFileStoreGateway,
}));

vi.mock('../../../utils/authorization/resourceAuthorization.js', () => ({
  authorizeFormAccess: vi.fn(async (
    _event: unknown,
    companyId: string | undefined,
    formId: string | undefined,
  ) => ({ companyId: companyId ?? '', formId: formId ?? '' })),
}));

describe('updateFields handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFileStoreGateway.storeJsonFile.mockResolvedValue(undefined);
  });

  it('should update form fields successfully', async () => {
    const fields = [{
      label: 'Nome completo',
      fieldType: 'shortAnswer',
      fieldId: 'field-1',
      aiAnalysis: { shouldAnalyse: false },
    }];
    const aiPrompt = { prompt: 'Analise as respostas', enabled: true };

    const event = {
      body: JSON.stringify({ fields, aiPrompt }),
      pathParameters: {
        companyId: 'company-123',
        formId: 'form-456',
      },
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event);
    const responseBody = JSON.parse(response.body);

    expect(response.statusCode).toBe(201);
    expect(responseBody.data.formId).toBe('form-456');
    expect(mockFileStoreGateway.storeJsonFile).toHaveBeenCalledWith(
      'test-bucket/company-123/fields/form-456/fields.json',
      JSON.stringify({ fields, aiPrompt })
    );
  });

  it('should accept a signature field', async () => {
    const fields = [{
      label: 'Assinatura',
      fieldType: 'signature',
      fieldId: 'field-signature',
      aiAnalysis: { shouldAnalyse: false },
    }];
    const aiPrompt = { prompt: 'Analise as respostas', enabled: true };

    const event = {
      body: JSON.stringify({ fields, aiPrompt }),
      pathParameters: {
        companyId: 'company-123',
        formId: 'form-456',
      },
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event);

    expect(response.statusCode).toBe(201);
    expect(mockFileStoreGateway.storeJsonFile).toHaveBeenCalledWith(
      'test-bucket/company-123/fields/form-456/fields.json',
      JSON.stringify({ fields, aiPrompt })
    );
  });

  it('should return unprocessable entity when fields are invalid', async () => {
    const event = {
      body: JSON.stringify({ fields: [{ fieldId: 'field-1' }], aiPrompt: { prompt: 'prompt', enabled: true } }),
      pathParameters: {
        companyId: 'company-123',
        formId: 'form-456',
      },
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event);

    expect(response.statusCode).toBe(422);
    expect(mockFileStoreGateway.storeJsonFile).not.toHaveBeenCalled();
  });

  it('should reject prompts longer than 3000 characters', async () => {
    const event = {
      body: JSON.stringify({ fields: [], aiPrompt: { prompt: 'a'.repeat(3001), enabled: true } }),
      pathParameters: { companyId: 'company-123', formId: 'form-456' },
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event);

    expect(response.statusCode).toBe(422);
    expect(mockFileStoreGateway.storeJsonFile).not.toHaveBeenCalled();
  });
});
