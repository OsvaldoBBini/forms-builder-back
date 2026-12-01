import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { AuthenticationError, RequestValidationError, ResourceNotFoundError } from '../../../errors/errorManager.js';
import { authorizeCompanyAccess, authorizeFormAccess } from './resourceAuthorization.js';

const { mockDatabaseGateway } = vi.hoisted(() => ({
  mockDatabaseGateway: {
    query: vi.fn(),
    get: vi.fn(),
    put: vi.fn(),
    update: vi.fn(),
    transact: vi.fn(),
  },
}));

vi.mock('../../adapters/database/index.js', () => ({
  databaseGateway: mockDatabaseGateway,
}));

describe('resource authorization', () => {
  const event = {
    requestContext: {
      authorizer: {
        jwt: {
          claims: { sub: 'user-123' },
        },
      },
    },
  } as unknown as APIGatewayProxyEvent;

  const companyRecord = {
    PK: 'USER#user-123',
    SK: 'COMPANY#company-123',
    userId: 'user-123',
    companyId: 'company-123',
    companyName: 'Company',
    cnpj: '11111111000191',
    role: 'user' as const,
    isDefault: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows a user with a company membership without checking the role', async () => {
    mockDatabaseGateway.get.mockResolvedValueOnce(companyRecord);

    await expect(authorizeCompanyAccess(event, 'company-123')).resolves.toBe('company-123');

    expect(mockDatabaseGateway.get).toHaveBeenCalledWith(
      'USER#user-123',
      'COMPANY#company-123',
    );
  });

  it('rejects a company that is not associated with the authenticated user', async () => {
    mockDatabaseGateway.get.mockResolvedValueOnce(null);

    await expect(authorizeCompanyAccess(event, 'company-456'))
      .rejects.toBeInstanceOf(ResourceNotFoundError);
  });

  it('requires an authenticated user', async () => {
    const unauthenticatedEvent = {
      requestContext: { authorizer: undefined },
    } as unknown as APIGatewayProxyEvent;

    await expect(authorizeCompanyAccess(unauthenticatedEvent, 'company-123'))
      .rejects.toBeInstanceOf(AuthenticationError);
    expect(mockDatabaseGateway.get).not.toHaveBeenCalled();
  });

  it('rejects a missing company ID without reading DynamoDB', async () => {
    await expect(authorizeCompanyAccess(event, undefined))
      .rejects.toBeInstanceOf(RequestValidationError);
    expect(mockDatabaseGateway.get).not.toHaveBeenCalled();
  });

  it('allows only forms stored under the authorized company partition', async () => {
    mockDatabaseGateway.get
      .mockResolvedValueOnce(companyRecord)
      .mockResolvedValueOnce({
        PK: 'COMPANY#company-123#FORMS',
        SK: 'FORM#form-123',
        companyId: 'company-123',
        formId: 'form-123',
        formName: 'Form',
        fieldsAddress: 'fields.json',
        createdAt: '2026-01-01T00:00:00.000Z',
      });

    await expect(authorizeFormAccess(event, 'company-123', 'form-123')).resolves.toEqual({
      companyId: 'company-123',
      formId: 'form-123',
    });

    expect(mockDatabaseGateway.get).toHaveBeenNthCalledWith(
      2,
      'COMPANY#company-123#FORMS',
      'FORM#form-123',
    );
  });

  it('rejects a form that is not stored under the company', async () => {
    mockDatabaseGateway.get
      .mockResolvedValueOnce(companyRecord)
      .mockResolvedValueOnce(null);

    await expect(authorizeFormAccess(event, 'company-123', 'other-form'))
      .rejects.toBeInstanceOf(ResourceNotFoundError);
  });

  it('rejects a missing form ID after validating the company', async () => {
    mockDatabaseGateway.get.mockResolvedValueOnce(companyRecord);

    await expect(authorizeFormAccess(event, 'company-123', undefined))
      .rejects.toBeInstanceOf(RequestValidationError);

    expect(mockDatabaseGateway.get).toHaveBeenCalledTimes(1);
  });
});
