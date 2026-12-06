import z from 'zod';
import { functionWrapper } from '../../../utils/functionWrapper.js';
import {
  formAiPromptSchema,
  formFieldContentSchema,
} from '../../../domain/entities/form/formContent.js';
import { fileStoreGateway } from '../../../adapters/fileStore/index.js';
import { UpdateFieldsUseCase } from './use-case/index.js';
import { authorizeFormAccess } from '../../../utils/authorization/resourceAuthorization.js';

const updateFieldsSchema = z.object({
  fields: z.array(formFieldContentSchema),
  aiPrompt: formAiPromptSchema,
});

export const handler = functionWrapper('updateField', async ({ event, logger }) => {
  const { companyId, formId } = event.pathParameters || {};

  const authorizedForm = await authorizeFormAccess(event, companyId, formId);
  const updateFieldsUseCase = new UpdateFieldsUseCase(fileStoreGateway);

  const { fields, aiPrompt } = updateFieldsSchema.parse(JSON.parse(event.body || ''));

  logger.info({ message: 'Input validation successful', fields });

  await updateFieldsUseCase.execute({ ...authorizedForm, fields, aiPrompt });

  return {
    statusCode: 201,
    body: JSON.stringify({
      data: { formId: authorizedForm.formId }
    }),
  };
});
