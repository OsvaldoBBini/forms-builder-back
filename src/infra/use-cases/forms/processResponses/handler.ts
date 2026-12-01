import z from 'zod';
import { bedrockGateway } from '../../../adapters/bedrock/index.js';
import { fileStoreGateway } from '../../../adapters/fileStore/index.js';
import { functionWrapper } from '../../../utils/functionWrapper.js';
import { ProcessResponsesUseCase } from './use-case/index.js';
import { authorizeFormAccess } from '../../../utils/authorization/resourceAuthorization.js';

const answerValueSchema = z.union([
  z.string().max(500),
  z.array(z.string()).min(1).max(5)
    .refine((values) => values.reduce((total, value) => total + value.length, 0) <= 500),
]);

const processResponsesSchema = z.object({
  answers: z.array(z.object({
    fieldId: z.string().min(1).max(128),
    answer: answerValueSchema,
  })).min(1).max(5),
}).superRefine(({ answers }, context) => {
  const fieldIds = answers.map(({ fieldId }) => fieldId);
  if (new Set(fieldIds).size !== fieldIds.length) {
    context.addIssue({
      code: 'custom',
      path: ['answers'],
      message: 'Each fieldId can only be submitted once',
    });
  }
});

export const handler = functionWrapper('processResponses', async ({ event, logger }) => {
  const { companyId, formId } = event.pathParameters || {};
  const authorizedForm = await authorizeFormAccess(event, companyId, formId);

  const { answers } = processResponsesSchema.parse(JSON.parse(event.body || ''));

  const useCase = new ProcessResponsesUseCase(fileStoreGateway, bedrockGateway, logger);
  const results = await useCase.execute({ ...authorizedForm, answers });

  return {
    statusCode: 200,
    body: JSON.stringify({
      data: {
        formId: authorizedForm.formId,
        results,
      },
    }),
  };
});
