import { functionWrapper } from '../../../utils/functionWrapper.js';
import { GetFormFieldsUseCase } from './use-case/index.js';
import { fileStoreGateway } from '../../../adapters/fileStore/index.js';
import { authorizeFormAccess } from '../../../utils/authorization/resourceAuthorization.js';

export const handler = functionWrapper('getFields', async ({ event, logger }) => {
  const { companyId, formId } = event.pathParameters || {};
  const authorizedForm = await authorizeFormAccess(event, companyId, formId);
  const getFormFieldsUseCase = new GetFormFieldsUseCase(fileStoreGateway);

  logger.info({ message: 'Fetching form fields for company', ...authorizedForm });

  const formContent = await getFormFieldsUseCase.execute(authorizedForm);

  return {
    statusCode: 200,
    body: JSON.stringify({
      data: {
        fields: formContent?.fields ?? [],
        aiPrompt: formContent?.aiPrompt ?? { prompt: '', enabled: false },
      }
    }),
  };
});
