import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { handler } from './handler.js';

const { mockFormsRepository, mockFileStoreGateway } = vi.hoisted(() => ({
  mockFormsRepository: {
    storeForm: vi.fn(),
    getForms: vi.fn(),
  },
  mockFileStoreGateway: {
    bucketName: 'test-bucket',
    getJsonFile: vi.fn(),
    storeJsonFile: vi.fn(),
    deleteFile: vi.fn(),
  },
}));

vi.mock('../../../repositories/formsRepository', () => ({
  FormsRepository: vi.fn().mockImplementation(() => mockFormsRepository),
}));

vi.mock('../../../adapters/fileStore', () => ({
  fileStoreGateway: mockFileStoreGateway,
}));

vi.mock('../../../utils/authorization/resourceAuthorization.js', () => ({
  authorizeCompanyAccess: vi.fn(async (_event: unknown, companyId: string | undefined) => companyId ?? ''),
}));

describe('createForm handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFormsRepository.storeForm.mockReset();
    mockFileStoreGateway.storeJsonFile.mockReset();
    mockFileStoreGateway.deleteFile.mockReset();
    mockFileStoreGateway.storeJsonFile.mockResolvedValue(undefined);
    mockFormsRepository.storeForm.mockResolvedValue(undefined);
  });

  it('should create a form successfully', async () => {
    const fields = [{
      label: 'Nome completo',
      fieldType: 'shortAnswer',
      fieldId: 'field-1',
      aiAnalysis: { shouldAnalyse: false },
    }];

    const event = {
      body: JSON.stringify({
        formName: 'Lead Form',
        aiPrompt: { prompt: 'Analise as respostas', enabled: true },
        fields,
      }),
      pathParameters: {
        companyId: 'company-123'
      }
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event);
    const responseBody = JSON.parse(response.body);

    expect(response.statusCode).toBe(201);
    expect(responseBody.data.form).toEqual(expect.any(String));

    expect(mockFileStoreGateway.storeJsonFile).toHaveBeenCalledWith(
      expect.stringContaining('test-bucket/company-123/fields/'),
      JSON.stringify({ fields, aiPrompt: { prompt: 'Analise as respostas', enabled: true } })
    );

    expect(mockFormsRepository.storeForm).toHaveBeenCalledWith(
      expect.objectContaining({
        companyId: 'company-123',
        formName: 'Lead Form',
        formId: expect.any(String),
        fieldsAddress: expect.stringContaining('test-bucket/company-123/fields/'),
      })
    );
  });

  it('should accept a signature field', async () => {
    const fields = [{
      label: 'Assinatura',
      fieldType: 'signature',
      fieldId: 'field-signature',
      aiAnalysis: { shouldAnalyse: false },
    }];

    const event = {
      body: JSON.stringify({
        formName: 'Contract Form',
        aiPrompt: { prompt: 'Analise as respostas', enabled: true },
        fields,
      }),
      pathParameters: {
        companyId: 'company-123'
      }
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event);
    const responseBody = JSON.parse(response.body);

    expect(response.statusCode).toBe(201);
    expect(responseBody.data.form).toEqual(expect.any(String));
    expect(mockFileStoreGateway.storeJsonFile).toHaveBeenCalledWith(
      expect.stringContaining('test-bucket/company-123/fields/'),
      JSON.stringify({ fields, aiPrompt: { prompt: 'Analise as respostas', enabled: true } })
    );
  });

  it('rejects prompts longer than 3000 characters', async () => {
    const event = {
      body: JSON.stringify({
        formName: 'Lead Form',
        aiPrompt: { prompt: 'a'.repeat(3001), enabled: true },
        fields: [],
      }),
      pathParameters: { companyId: 'company-123' },
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event);

    expect(response.statusCode).toBe(422);
    expect(mockFileStoreGateway.storeJsonFile).not.toHaveBeenCalled();
    expect(mockFormsRepository.storeForm).not.toHaveBeenCalled();
  });
});
