import { DeleteFormUseCase } from './use-case/index.js';
import { FormsRepository } from '../../../repositories/formsRepository.js';
import { functionWrapper } from '../../../utils/functionWrapper.js';
import { databaseGateway } from '../../../adapters/database/index.js';
import { fileStoreGateway } from '../../../adapters/fileStore/index.js';
import { authorizeFormAccess } from '../../../utils/authorization/resourceAuthorization.js';

export const handler = functionWrapper('deleteForm', async ({ event, logger }) => {
  const { companyId, formId } = event.pathParameters || {};
  const authorizedForm = await authorizeFormAccess(event, companyId, formId);
  const formsRepository = new FormsRepository(databaseGateway);
  const deleteFormUseCase = new DeleteFormUseCase(formsRepository, fileStoreGateway);

  await deleteFormUseCase.execute(authorizedForm.companyId, authorizedForm.formId);

  logger.info({
    message: 'Form deleted successfully',
    ...authorizedForm,
  });

  return {
    statusCode: 200,
    body: JSON.stringify({
      data: { formId: authorizedForm.formId },
    }),
  };
});
