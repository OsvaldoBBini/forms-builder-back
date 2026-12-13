import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { handler } from './handler.js';

const { mockFormsRepository, mockFileStoreGateway, mockAuthorizeFormAccess } = vi.hoisted(() => ({
  mockFormsRepository: {
    getFormByCompanyIdAndFormId: vi.fn(),
    deleteForm: vi.fn(),
  },
  mockFileStoreGateway: {
    bucketName: 'test-bucket',
    deleteFile: vi.fn(),
  },
  mockAuthorizeFormAccess: vi.fn(),
}));

vi.mock('../../../repositories/formsRepository', () => ({
  FormsRepository: vi.fn().mockImplementation(() => mockFormsRepository),
}));

vi.mock('../../../adapters/fileStore', () => ({
  fileStoreGateway: mockFileStoreGateway,
}));

vi.mock('../../../utils/authorization/resourceAuthorization.js', () => ({
  authorizeFormAccess: mockAuthorizeFormAccess,
}));

describe('deleteForm handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthorizeFormAccess.mockResolvedValue({
      companyId: 'company-123',
      formId: 'form-456',
    });
    mockFormsRepository.getFormByCompanyIdAndFormId.mockResolvedValue({
      companyId: 'company-123',
      formId: 'form-456',
      formName: 'Lead Form',
      createdAt: '2024-01-01T00:00:00.000Z',
      fieldsAddress: 'test-bucket/company-123/fields/form-456/fields.json',
    });
  });

  it('should delete the form record and fields file', async () => {
    mockFileStoreGateway.deleteFile.mockResolvedValue(undefined);
    mockFormsRepository.deleteForm.mockResolvedValue(undefined);
    const event = {
      pathParameters: {
        companyId: 'company-123',
        formId: 'form-456',
      },
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event);

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).data.formId).toBe('form-456');
    expect(mockFileStoreGateway.deleteFile).toHaveBeenCalledWith(
      'test-bucket/company-123/fields/form-456/fields.json',
    );
    expect(mockFormsRepository.deleteForm).toHaveBeenCalledWith('company-123', 'form-456');
  });
});
