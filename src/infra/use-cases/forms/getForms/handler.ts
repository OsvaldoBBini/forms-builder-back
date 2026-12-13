import { FormsRepository } from '../../../repositories/formsRepository.js';
import { GetFormsUseCase } from './use-case/index.js';
import { functionWrapper } from '../../../utils/functionWrapper.js';
import { databaseGateway } from '../../../adapters/database/index.js';
import { authorizeCompanyAccess } from '../../../utils/authorization/resourceAuthorization.js';

export const handler = functionWrapper('getForms', async ({ event, logger }) => {
  const { companyId } = event.pathParameters || {};
  const authorizedCompanyId = await authorizeCompanyAccess(event, companyId);
  const formsRepository = new FormsRepository(databaseGateway);
  const getFormsUseCase = new GetFormsUseCase(formsRepository);

  logger.info({ message: 'Fetching forms for company', companyId: authorizedCompanyId });

  const forms = await getFormsUseCase.execute({ companyId: authorizedCompanyId });

  return {
    statusCode: 200,
    body: JSON.stringify({
      data: {
        items: forms || []
      }
    }),
  };
});
