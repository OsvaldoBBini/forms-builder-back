import { databaseGateway } from '../../../adapters/database/index.js';
import { formResponseFileStoreGateway } from '../../../adapters/fileStore/index.js';
import { CustomerRepository } from '../../../repositories/customerRepository.js';
import { authorizeFormAccess } from '../../../utils/authorization/resourceAuthorization.js';
import { functionWrapper } from '../../../utils/functionWrapper.js';
import { AuthenticationError } from '../../../../errors/errorManager.js';
import { FormResponseRepository } from '../../../repositories/formResponseRepository.js';
import { submitResponsePathSchema, submitResponseSchema } from './schema.js';
import { SubmitResponseUseCase } from './use-case/index.js';

export const handler = functionWrapper('submitFormResponse', async ({ event, logger }) => {
  const { companyId, customerId, formId } =
    submitResponsePathSchema.parse(event.pathParameters ?? {});
  const authorizedForm = await authorizeFormAccess(event, companyId, formId);
  const input = submitResponseSchema.parse(JSON.parse(event.body || ''));
  const operatorUserId = event.requestContext.authorizer?.jwt?.claims.sub;
  if (typeof operatorUserId !== 'string') {
    throw new AuthenticationError('Authenticated user not found');
  }

  const useCase = new SubmitResponseUseCase(
    new FormResponseRepository(databaseGateway),
    new CustomerRepository(databaseGateway),
    formResponseFileStoreGateway,
  );
  const result = await useCase.execute({
    ...input,
    companyId: authorizedForm.companyId,
    customerId,
    formId: authorizedForm.formId,
    operatorUserId,
  });

  logger.info({
    message: 'Form response saved',
    companyId: authorizedForm.companyId,
    customerId,
    formId: authorizedForm.formId,
    responseId: result.responseId,
  });

  return {
    statusCode: 201,
    body: JSON.stringify({ data: result }),
  };
});
