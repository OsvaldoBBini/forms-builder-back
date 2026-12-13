import z from 'zod';
import { FormsRepository } from '../../../repositories/formsRepository.js';
import { UpdateFormUseCase } from './use-case/index.js';
import { functionWrapper } from '../../../utils/functionWrapper.js';
import { databaseGateway } from '../../../adapters/database/index.js';
import { authorizeFormAccess } from '../../../utils/authorization/resourceAuthorization.js';

const updateFormSchema = z.object({
  formName: z.string()
    .min(2, { message: 'Form name must be at least 2 characters long.' })
    .max(20, { message: 'Form name must be at most 20 characters long.' }),
});

export const handler = functionWrapper('updateForm', async ({ event, logger }) => {
  const { companyId, formId } = event.pathParameters || {};
  const authorizedForm = await authorizeFormAccess(event, companyId, formId);
  const { formName } = updateFormSchema.parse(JSON.parse(event.body || ''));
  const formsRepository = new FormsRepository(databaseGateway);
  const updateFormUseCase = new UpdateFormUseCase(formsRepository);

  logger.info({ message: 'Input validation successful', ...authorizedForm, formName });

  await updateFormUseCase.execute({ ...authorizedForm, formName });

  return {
    statusCode: 200,
    body: JSON.stringify({
      data: { formId: authorizedForm.formId },
    }),
  };
});
