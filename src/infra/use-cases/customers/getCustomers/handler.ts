import { CustomerRepository } from '../../../repositories/customerRepository.js';
import { GetCustomersUseCase } from './use-case/index.js';
import { functionWrapper } from '../../../utils/functionWrapper.js';
import { databaseGateway } from '../../../adapters/database/index.js';
import { authorizeCompanyAccess } from '../../../utils/authorization/resourceAuthorization.js';

export const handler = functionWrapper('getCustomers', async ({ event, logger }) => {
  const { companyId } = event.pathParameters || {};
  const authorizedCompanyId = await authorizeCompanyAccess(event, companyId);
  const customerRepository = new CustomerRepository(databaseGateway);
  const getCustomersUseCase = new GetCustomersUseCase(customerRepository);

  logger.info({ message: 'Fetching customers for company', companyId: authorizedCompanyId });

  const customers = await getCustomersUseCase.execute({ companyId: authorizedCompanyId });

  return {
    statusCode: 200,
    body: JSON.stringify({
      data: {
        items: customers || []
      }
    }),
  };
});