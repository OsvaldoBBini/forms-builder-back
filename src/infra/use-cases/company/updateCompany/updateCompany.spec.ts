import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { RequestValidationError, ResourceNotFoundError } from '../../../../errors/errorManager.js';
import { handler } from './handler.js';

const { mockCompanyRepository, mockAuthorizeCompanyAccess } = vi.hoisted(() => ({
  mockCompanyRepository: {
    putCompany: vi.fn(),
    getCompaniesByUserId: vi.fn(),
    getCompanyByUserIdAndCompanyId: vi.fn(),
    updateCompany: vi.fn(),
  },
  mockAuthorizeCompanyAccess: vi.fn(),
}));

vi.mock('../../../repositories/companyRepository.js', () => ({
  CompanyRepository: vi.fn().mockImplementation(() => mockCompanyRepository),
}));

vi.mock('../../../utils/authorization/resourceAuthorization.js', () => ({
  authorizeCompanyAccess: mockAuthorizeCompanyAccess,
}));

describe('updateCompany handler', () => {
  const mockUserId = 'user-123';
  const mockCompanyId = 'company-2';
  const body = {
    companyName: 'Acme Corporation',
    cnpj: '11111111000191',
    isDefault: true,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthorizeCompanyAccess.mockImplementation(async (_event: unknown, companyId: string | undefined) => {
      if (!companyId) {
        throw new RequestValidationError('companyId is required');
      }
      return companyId;
    });
  });

  it('updates company details and returns the company id', async () => {
    const event = {
      body: JSON.stringify(body),
      pathParameters: { companyId: mockCompanyId },
      requestContext: {
        authorizer: {
          jwt: {
            claims: { sub: mockUserId },
          },
        },
      },
    } as unknown as APIGatewayProxyEvent;

    mockAuthorizeCompanyAccess.mockResolvedValueOnce(mockCompanyId);
    mockCompanyRepository.getCompaniesByUserId.mockResolvedValueOnce([
      { companyId: 'company-1', isDefault: true },
      { companyId: mockCompanyId, isDefault: false },
    ]);
    mockCompanyRepository.updateCompany.mockResolvedValueOnce(undefined);

    const response = await handler(event);

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body)).toEqual({ data: { company: mockCompanyId } });
    expect(mockAuthorizeCompanyAccess).toHaveBeenCalledWith(event, mockCompanyId);
    expect(mockCompanyRepository.getCompaniesByUserId).toHaveBeenCalledWith(mockUserId);
    expect(mockCompanyRepository.updateCompany).toHaveBeenCalledWith({
      ...body,
      companyId: mockCompanyId,
      userId: mockUserId,
      defaultCompanyId: 'company-1',
    });
  });

  it('returns a validation error when the company id is missing', async () => {
    const event = {
      body: JSON.stringify(body),
      pathParameters: {},
      requestContext: {
        authorizer: {
          jwt: {
            claims: { sub: mockUserId },
          },
        },
      },
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event);

    expect(response.statusCode).toBe(422);
    expect(JSON.parse(response.body).data.message).toBe('companyId is required');
    expect(mockCompanyRepository.updateCompany).not.toHaveBeenCalled();
  });

  it('rejects invalid company data', async () => {
    const event = {
      body: JSON.stringify({ ...body, cnpj: 'invalid' }),
      pathParameters: { companyId: mockCompanyId },
      requestContext: {
        authorizer: {
          jwt: {
            claims: { sub: mockUserId },
          },
        },
      },
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event);

    expect(response.statusCode).toBe(422);
    expect(mockCompanyRepository.updateCompany).not.toHaveBeenCalled();
  });

  it('does not update a company the user cannot access', async () => {
    const event = {
      body: JSON.stringify(body),
      pathParameters: { companyId: mockCompanyId },
      requestContext: {
        authorizer: {
          jwt: {
            claims: { sub: mockUserId },
          },
        },
      },
    } as unknown as APIGatewayProxyEvent;
    mockAuthorizeCompanyAccess.mockRejectedValueOnce(new ResourceNotFoundError('Resource not found'));

    const response = await handler(event);

    expect(response.statusCode).toBe(404);
    expect(mockCompanyRepository.updateCompany).not.toHaveBeenCalled();
  });
});
