import { DeleteCustomerUseCase } from './use-case/index.js';
import { CustomerRepository } from '../../../repositories/customerRepository.js';
import { functionWrapper } from '../../../utils/functionWrapper.js';
import { databaseGateway } from '../../../adapters/database/index.js';
import { authorizeCustomerAccess } from '../../../utils/authorization/resourceAuthorization.js';

export const handler = functionWrapper('deleteCustomer', async ({ event, logger }) => {
  const { companyId, customerId } = event.pathParameters || {};
  const authorizedCustomer = await authorizeCustomerAccess(event, companyId, customerId);
  const customerRepository = new CustomerRepository(databaseGateway);
  const deleteCustomerUseCase = new DeleteCustomerUseCase(customerRepository);

  await deleteCustomerUseCase.execute(
    authorizedCustomer.companyId,
    authorizedCustomer.customerId,
  );

  logger.info({
    message: 'Customer deleted successfully',
    ...authorizedCustomer,
  });

  return {
    statusCode: 200,
    body: JSON.stringify({
      data: { customerId: authorizedCustomer.customerId },
    }),
  };
});
