import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { APIGatewayProxyEvent } from 'aws-lambda';
import { handler } from './handler.js';

const { mockFormsRepository } = vi.hoisted(() => ({
  mockFormsRepository: {
    getForms: vi.fn(),
    storeForm: vi.fn(),
  },
}));

vi.mock('../../../repositories/formsRepository', () => ({
  FormsRepository: vi.fn().mockImplementation(() => mockFormsRepository),
}));

vi.mock('../../../utils/authorization/resourceAuthorization.js', () => ({
  authorizeCompanyAccess: vi.fn(async (_event: unknown, companyId: string | undefined) => companyId ?? ''),
}));

describe('getForms handler', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockFormsRepository.getForms.mockReset();
  });

  it('should return forms list successfully', async () => {
    const event = {
      pathParameters: {
        companyId: 'company-123'
      }
    } as unknown as APIGatewayProxyEvent;

    const mockForms = [
      {
        companyId: 'company-123',
        formId: 'form-123',
        formName: 'Lead Form',
        createdAt: '2024-01-01T00:00:00.000Z'
      }
    ];

    mockFormsRepository.getForms.mockResolvedValueOnce(mockForms);

    const response = await handler(event);
    const responseBody = JSON.parse(response.body);

    expect(response.statusCode).toBe(200);
    expect(responseBody.data.items).toHaveLength(1);
    expect(responseBody.data.items[0].formName).toBe('Lead Form');

    expect(mockFormsRepository.getForms).toHaveBeenCalledWith('company-123');
  });
});
