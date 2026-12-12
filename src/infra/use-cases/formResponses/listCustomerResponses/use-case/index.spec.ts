import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ListCustomerResponsesUseCase } from './index.js';

describe('ListCustomerResponsesUseCase', () => {
  const responseRepository = {
    list: vi.fn(),
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('returns response summaries including the full signing timestamp', async () => {
    const items = [{ responseId: 'response-1', formId: 'form-1', signedAt: '2026-12-12T15:00:00.000Z' }];
    responseRepository.list.mockResolvedValue(items);
    const useCase = new ListCustomerResponsesUseCase(responseRepository as any);

    await expect(useCase.execute({
      companyId: 'company-123',
      customerId: 'customer-456',
    })).resolves.toEqual(items);

    expect(responseRepository.list).toHaveBeenCalledWith('company-123', 'customer-456');
  });
});
