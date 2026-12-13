import { describe, expect, it, vi } from 'vitest';
import type { DynamoDBStreamEvent } from 'aws-lambda';

const { mockExecute } = vi.hoisted(() => ({
  mockExecute: vi.fn(),
}));

vi.mock('./use-case/index.js', () => ({
  DeleteCustomerDataUseCase: vi.fn().mockImplementation(() => ({
    execute: mockExecute,
  })),
}));

vi.mock('../../../adapters/fileStore/index.js', () => ({
  fileStoreGateway: { bucketName: 'test-bucket' },
}));

vi.mock('../../../repositories/formResponseRepository.js', () => ({
  FormResponseRepository: vi.fn(),
}));

import { handler } from './handler.js';

describe('deleteCustomerData stream handler', () => {
  it('processes customer REMOVE stream records', async () => {
    mockExecute.mockResolvedValue(undefined);
    const event = {
      Records: [{
        eventName: 'REMOVE',
        dynamodb: {
          OldImage: {
            PK: { S: 'COMPANY#company-123#CUSTOMERS' },
            SK: { S: 'CUSTOMER#customer-456' },
          },
        },
      }],
    } as unknown as DynamoDBStreamEvent;

    await handler(event);

    expect(mockExecute).toHaveBeenCalledWith('company-123', 'customer-456');
  });

  it('ignores non-remove and non-customer records', async () => {
    mockExecute.mockClear();
    const event = {
      Records: [{
        eventName: 'INSERT',
        dynamodb: {
          OldImage: {
            PK: { S: 'COMPANY#company-123#CUSTOMERS' },
            SK: { S: 'CUSTOMER#customer-456' },
          },
        },
      }],
    } as unknown as DynamoDBStreamEvent;

    await handler(event);

    expect(mockExecute).not.toHaveBeenCalled();
  });
});
