import z from 'zod';
import { CustomerRepository } from '../../../repositories/customerRepository.js';
import { UpdateCustomerUseCase } from './use-case/index.js';
import { functionWrapper } from '../../../utils/functionWrapper.js';
import { databaseGateway } from '../../../adapters/database/index.js';
import { authorizeCompanyAccess } from '../../../utils/authorization/resourceAuthorization.js';
import { RequestValidationError } from '../../../../errors/errorManager.js';

const updateCustomerSchema = z.object({
  email: z.email({message: 'Invalid email format.'}).nullable(),
  cpf: z.string().regex(/^\d{11}$/, { message: 'CPF must be 11 digits long.' }),
  phoneNumber: z.string().regex(/^[1-9]{2}9\d{8}$/, { message: 'Phone number must be 11 digits long.' }),
  fullName: z.string().min(2,{message: 'Full name must be at least 2 characters long.'}).max(50,{message: 'Full name must be at most 50 characters long.'}),
  birthDate: z.string(),
});

export const handler = functionWrapper('updateCustomer', async ({ event, logger }) => {
  const { companyId, customerId } = event.pathParameters || {};
  const authorizedCompanyId = await authorizeCompanyAccess(event, companyId);
  if (!customerId) {
    throw new RequestValidationError('customerId is required');
  }

  const customerRepository = new CustomerRepository(databaseGateway);
  const updateCustomerUseCase = new UpdateCustomerUseCase(customerRepository);

  const {
    email,
    cpf,
    phoneNumber,
    fullName,
    birthDate,
  } = updateCustomerSchema.parse(JSON.parse(event.body || ''));

  logger.info({
    message: 'Customer input validation successful',
    companyId: authorizedCompanyId,
    customerId,
  });

  const customer = await updateCustomerUseCase.execute({ companyId: authorizedCompanyId, customerId, email, cpf, phoneNumber, fullName, birthDate });

  return {
    statusCode: 200,
    body: JSON.stringify({
      data: { customer }
    }),
  };
});