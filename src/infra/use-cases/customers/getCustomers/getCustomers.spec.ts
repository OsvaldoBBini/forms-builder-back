import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { RequestValidationError } from '../../../../errors/errorManager.js';
import { handler } from './handler.js';

const { mockCustomerRepository, mockAuthorizeCompanyAccess } = vi.hoisted(() => ({
  mockCustomerRepository: {
    getCustomers: vi.fn(),
    storeCustomer: vi.fn(),
    updateCustomer: vi.fn(),
  },
  mockAuthorizeCompanyAccess: vi.fn(),
}));

vi.mock('../../../repositories/customerRepository', () => ({
  CustomerRepository: vi.fn().mockImplementation(() => mockCustomerRepository),
}));

vi.mock('../../../utils/authorization/resourceAuthorization.js', () => ({
  authorizeCompanyAccess: mockAuthorizeCompanyAccess,
}));

describe('getCustomers handler', () => {
  const mockCompanyId = 'company-123';

  beforeEach(() => {
    vi.clearAllMocks();
    mockCustomerRepository.getCustomers.mockReset();
    mockAuthorizeCompanyAccess.mockImplementation(async (_event: unknown, companyId: string | undefined) => {
      if (!companyId) {
        throw new RequestValidationError('companyId is required');
      }
      return companyId;
    });
  });

  it('should return all customers for a company successfully', async () => {
    const mockCustomers = [
      {
        companyId: mockCompanyId,
        email: 'john.doe@example.com',
        cpf: '12345678901',
        phoneNumber: '11987654321',
        fullName: 'John Doe',
        birthDate: '09/12/1990',
        customerId: 'customer-1',
      },
      {
        companyId: mockCompanyId,
        email: 'jane.doe@example.com',
        cpf: '98765432109',
        phoneNumber: '11987654322',
        fullName: 'Jane Doe',
        birthDate: '31/01/1985',
        customerId: 'customer-2',
      },
    ];

    const event = {
      pathParameters: { companyId: mockCompanyId },
    } as unknown as APIGatewayProxyEvent;

    mockCustomerRepository.getCustomers.mockResolvedValueOnce(mockCustomers);

    const response = await handler(event);
    const responseBody = JSON.parse(response.body);

    expect(response.statusCode).toBe(200);
    expect(responseBody.data.items).toEqual(mockCustomers);
    expect(responseBody.data.items).toHaveLength(2);
    expect(mockCustomerRepository.getCustomers).toHaveBeenCalledWith(mockCompanyId);
  });

  it('should return empty array when no customers exist', async () => {
    const event = {
      pathParameters: { companyId: mockCompanyId },
    } as unknown as APIGatewayProxyEvent;

    mockCustomerRepository.getCustomers.mockResolvedValueOnce(undefined);

    const response = await handler(event);
    const responseBody = JSON.parse(response.body);

    expect(response.statusCode).toBe(200);
    expect(responseBody.data.items).toEqual([]);
    expect(mockCustomerRepository.getCustomers).toHaveBeenCalledWith(mockCompanyId);
  });

  it('should return a validation error when company ID is missing', async () => {
    const event = { pathParameters: {} } as unknown as APIGatewayProxyEvent;

    const response = await handler(event);
    const responseBody = JSON.parse(response.body);

    expect(response.statusCode).toBe(422);
    expect(responseBody.data.message).toBe('companyId is required');
    expect(mockCustomerRepository.getCustomers).not.toHaveBeenCalled();
  });
});