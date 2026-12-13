import { FormsRepository } from '../../../repositories/formsRepository.js';
import { CreateFormUseCase } from './use-case/index.js';
import { functionWrapper } from '../../../utils/functionWrapper.js';
import { databaseGateway } from '../../../adapters/database/index.js';
import { fileStoreGateway } from '../../../adapters/fileStore/index.js';
import { authorizeCompanyAccess } from '../../../utils/authorization/resourceAuthorization.js';
import { createFormSchema } from './schema.js';

export const handler = functionWrapper('createForm', async ({ event, logger }) => {
  const { companyId } = event.pathParameters || {};

  const authorizedCompanyId = await authorizeCompanyAccess(event, companyId);
  const formsRepository = new FormsRepository(databaseGateway);
  const createFormUseCase = new CreateFormUseCase(formsRepository, fileStoreGateway);

  const { formName, aiPrompt, fields } = createFormSchema.parse(JSON.parse(event.body || ''));

  logger.info({ message: 'Input validation successful', formName });

  const form = await createFormUseCase.execute({
    companyId: authorizedCompanyId,
    formName,
    aiPrompt,
    fields,
  });

  return {
    statusCode: 201,
    body: JSON.stringify({
      data: { form }
    }),
  };
});
