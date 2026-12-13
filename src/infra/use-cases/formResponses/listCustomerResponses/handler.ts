import z from 'zod';
import { CustomerRepository } from '../../../repositories/customerRepository.js';
import { authorizeCompanyAccess } from '../../../utils/authorization/resourceAuthorization.js';
import { functionWrapper } from '../../../utils/functionWrapper.js';
import { ResourceNotFoundError } from '../../../../errors/errorManager.js';
import { databaseGateway } from '../../../adapters/database/index.js';
import { FormResponseRepository } from '../../../repositories/formResponseRepository.js';
import { ListCustomerResponsesUseCase } from './use-case/index.js';

const pathSchema = z.object({
  companyId: z.string().min(1),
  customerId: z.string().min(1),
});

export const handler = functionWrapper('listCustomerResponses', async ({ event, logger }) => {
  const { companyId, customerId } = pathSchema.parse(event.pathParameters ?? {});
  const authorizedCompanyId = await authorizeCompanyAccess(event, companyId);
  const customerRepository = new CustomerRepository(databaseGateway);
  const customer = await customerRepository.getCustomerByCompanyIdAndCustomerId(
    authorizedCompanyId,
    customerId,
  );
  if (!customer) {
    throw new ResourceNotFoundError('Customer not found');
  }

  const useCase = new ListCustomerResponsesUseCase(new FormResponseRepository(databaseGateway));
  const items = await useCase.execute({
    companyId: authorizedCompanyId,
    customerId,
  });

  logger.info({
    message: 'Customer form responses listed',
    companyId: authorizedCompanyId,
    customerId,
    itemCount: items.length,
  });

  return {
    statusCode: 200,
    body: JSON.stringify({ data: { items } }),
  };
});
