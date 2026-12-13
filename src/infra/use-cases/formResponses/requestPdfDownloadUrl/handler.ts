import z from 'zod';
import { databaseGateway } from '../../../adapters/database/index.js';
import { formResponseFileStoreGateway } from '../../../adapters/fileStore/index.js';
import { CustomerRepository } from '../../../repositories/customerRepository.js';
import { authorizeCompanyAccess } from '../../../utils/authorization/resourceAuthorization.js';
import { functionWrapper } from '../../../utils/functionWrapper.js';
import { ResourceNotFoundError } from '../../../../errors/errorManager.js';
import { FormResponseRepository } from '../../../repositories/formResponseRepository.js';
import { RequestPdfDownloadUrlUseCase } from './use-case/index.js';

const pathSchema = z.object({
  companyId: z.string().min(1),
  customerId: z.string().min(1),
  responseId: z.string().uuid(),
});

export const handler = functionWrapper('requestResponsePdfDownloadUrl', async ({ event, logger }) => {
  const { companyId, customerId, responseId } = pathSchema.parse(event.pathParameters ?? {});
  const authorizedCompanyId = await authorizeCompanyAccess(event, companyId);
  const customerRepository = new CustomerRepository(databaseGateway);
  const customer = await customerRepository.getCustomerByCompanyIdAndCustomerId(
    authorizedCompanyId,
    customerId,
  );
  if (!customer) {
    throw new ResourceNotFoundError('Customer not found');
  }

  const useCase = new RequestPdfDownloadUrlUseCase(
    new FormResponseRepository(databaseGateway),
    formResponseFileStoreGateway,
  );
  const result = await useCase.execute({
    companyId: authorizedCompanyId,
    customerId,
    responseId,
  });

  logger.info({
    message: 'Response PDF download URL created',
    companyId: authorizedCompanyId,
    customerId,
    responseId,
  });

  return {
    statusCode: 200,
    body: JSON.stringify({ data: result }),
  };
});
