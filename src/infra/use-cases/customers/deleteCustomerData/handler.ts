import type { DynamoDBStreamEvent } from 'aws-lambda';
import { Logger } from '@aws-lambda-powertools/logger';
import { databaseGateway } from '../../../adapters/database/index.js';
import { fileStoreGateway } from '../../../adapters/fileStore/index.js';
import { FormResponseRepository } from '../../../repositories/formResponseRepository.js';
import { DeleteCustomerDataUseCase } from './use-case/index.js';

const logger = new Logger({ serviceName: 'deleteCustomerData' });

export async function handler(event: DynamoDBStreamEvent): Promise<void> {
  for (const record of event.Records) {
    if (record.eventName !== 'REMOVE') {
      continue;
    }

    const oldImage = record.dynamodb?.OldImage;
    const pk = oldImage?.PK?.S;
    const sk = oldImage?.SK?.S;

    if (!pk?.startsWith('COMPANY#') || !pk.endsWith('#CUSTOMERS') || !sk?.startsWith('CUSTOMER#')) {
      continue;
    }

    const companyId = pk.slice('COMPANY#'.length, -'#CUSTOMERS'.length);
    const customerId = sk.slice('CUSTOMER#'.length);
    const responseRepository = new FormResponseRepository(databaseGateway);
    const useCase = new DeleteCustomerDataUseCase(responseRepository, fileStoreGateway);

    await useCase.execute(companyId, customerId);
    logger.info({
      message: 'Customer response data deleted',
      companyId,
      customerId,
    });
  }
}
