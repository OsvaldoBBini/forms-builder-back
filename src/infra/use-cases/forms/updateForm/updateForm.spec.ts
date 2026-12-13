import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { RequestValidationError } from '../../../../errors/errorManager.js';
import { handler } from './handler.js';

const { mockFormsRepository, mockDatabaseGateway, mockAuthorizeFormAccess } = vi.hoisted(() => ({
  mockFormsRepository: {
    getForms: vi.fn(),
    storeForm: vi.fn(),
    updateForm: vi.fn(),
  },
  mockDatabaseGateway: {
    query: vi.fn(),
    get: vi.fn(),
    put: vi.fn(),
    update: vi.fn(),
  },
  mockAuthorizeFormAccess: vi.fn(),
}));

vi.mock('../../../repositories/formsRepository', () => ({
  FormsRepository: vi.fn().mockImplementation(() => mockFormsRepository),
}));

vi.mock('../../../adapters/database', () => ({
  databaseGateway: mockDatabaseGateway,
}));

vi.mock('../../../utils/authorization/resourceAuthorization.js', () => ({
  authorizeFormAccess: mockAuthorizeFormAccess,
}));

describe('updateForm handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFormsRepository.updateForm.mockResolvedValue(undefined);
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

  it('should update only the form name', async () => {
    const event = {
      body: JSON.stringify({ formName: 'Updated Form' }),
      pathParameters: {
        companyId: 'company-123',
        formId: 'form-456',
      },
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event);
    const responseBody = JSON.parse(response.body);

    expect(response.statusCode).toBe(200);
    expect(responseBody.data.formId).toBe('form-456');
    expect(mockFormsRepository.updateForm).toHaveBeenCalledWith({
      companyId: 'company-123',
      formId: 'form-456',
      formName: 'Updated Form',
    });
  });

  it('should reject a form name outside the allowed length', async () => {
    const event = {
      body: JSON.stringify({ formName: 'A' }),
      pathParameters: {
        companyId: 'company-123',
        formId: 'form-456',
      },
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event);

    expect(response.statusCode).toBe(422);
    expect(mockFormsRepository.updateForm).not.toHaveBeenCalled();
  });

  it('should return a validation error when companyId is missing', async () => {
    const event = {
      body: JSON.stringify({ formName: 'Updated Form' }),
      pathParameters: {
        formId: 'form-456',
      },
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event);

    expect(response.statusCode).toBe(422);
    expect(JSON.parse(response.body).data.message).toBe('companyId is required');
    expect(mockFormsRepository.updateForm).not.toHaveBeenCalled();
  });
});
