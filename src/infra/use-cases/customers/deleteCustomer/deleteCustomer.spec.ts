import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { handler } from './handler.js';

const { mockCustomerRepository, mockAuthorizeCustomerAccess } = vi.hoisted(() => ({
  mockCustomerRepository: {
    deleteCustomer: vi.fn(),
  },
  mockAuthorizeCustomerAccess: vi.fn(),
}));

vi.mock('../../../repositories/customerRepository', () => ({
  CustomerRepository: vi.fn().mockImplementation(() => mockCustomerRepository),
}));

vi.mock('../../../utils/authorization/resourceAuthorization.js', () => ({
  authorizeCustomerAccess: mockAuthorizeCustomerAccess,
}));

describe('deleteCustomer handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthorizeCustomerAccess.mockResolvedValue({
      companyId: 'company-123',
      customerId: 'customer-456',
    });
  });

  it('should delete the authorized customer', async () => {
    mockCustomerRepository.deleteCustomer.mockResolvedValue(undefined);
    const event = {
      pathParameters: {
        companyId: 'company-123',
        customerId: 'customer-456',
      },
    } as unknown as APIGatewayProxyEvent;

    const response = await handler(event);

    expect(response.statusCode).toBe(200);
    expect(JSON.parse(response.body).data.customerId).toBe('customer-456');
    expect(mockCustomerRepository.deleteCustomer).toHaveBeenCalledWith('company-123', 'customer-456');
  });
});
