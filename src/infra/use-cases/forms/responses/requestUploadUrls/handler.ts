import z from 'zod';
import { databaseGateway } from '../../../../adapters/database/index.js';
import { CustomerRepository } from '../../../customers/repository/customerRepository.js';
import { presignedUploadGateway } from '../../../../adapters/fileStore/index.js';
import { authorizeFormAccess } from '../../../../utils/authorization/resourceAuthorization.js';
import { functionWrapper } from '../../../../utils/functionWrapper.js';
import { RequestUploadUrlsUseCase } from './use-case/index.js';

const pathParametersSchema = z.object({
  companyId: z.string().min(1),
  customerId: z.string().min(1),
  formId: z.string().min(1),
});

export const handler = functionWrapper('requestResponseUploadUrls', async ({ event, logger }) => {
  const { companyId, customerId, formId } = pathParametersSchema.parse(event.pathParameters ?? {});
  const authorizedForm = await authorizeFormAccess(event, companyId, formId);
  const customerRepository = new CustomerRepository(databaseGateway);
  const useCase = new RequestUploadUrlsUseCase(presignedUploadGateway, customerRepository);

  const uploadUrls = await useCase.execute({
    companyId: authorizedForm.companyId,
    customerId,
    formId: authorizedForm.formId,
  });

  logger.info({
    message: 'Response upload URLs created',
    companyId: authorizedForm.companyId,
    customerId,
    formId: authorizedForm.formId,
  });

  return {
    statusCode: 201,
    body: JSON.stringify({ data: uploadUrls }),
  };
});
