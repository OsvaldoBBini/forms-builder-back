import type { APIGatewayProxyEvent } from 'aws-lambda';
import { AuthenticationError, RequestValidationError, ResourceNotFoundError } from '../../../errors/errorManager.js';
import { databaseGateway } from '../../adapters/database/index.js';
import { CompanyRepository } from '../../use-cases/company/repository/companyRepository.js';
import { FormsRepository } from '../../use-cases/forms/repository/formsRepository.js';

const companyRepository = new CompanyRepository(databaseGateway);
const formsRepository = new FormsRepository(databaseGateway);

function getUserId(event: APIGatewayProxyEvent): string {
  const userId = event.requestContext.authorizer?.jwt?.claims.sub;
  if (typeof userId !== 'string') {
    throw new AuthenticationError('Authenticated user not found');
  }
  return userId;
}

export async function authorizeCompanyAccess(
  event: APIGatewayProxyEvent,
  companyId: string | undefined,
): Promise<string> {
  if (!companyId) {
    throw new RequestValidationError('companyId is required');
  }

  const company = await companyRepository.getCompanyByUserIdAndCompanyId(getUserId(event), companyId);
  if (!company) {
    throw new ResourceNotFoundError('Resource not found');
  }

  return companyId;
}

export async function authorizeFormAccess(
  event: APIGatewayProxyEvent,
  companyId: string | undefined,
  formId: string | undefined,
): Promise<{ companyId: string; formId: string }> {
  const authorizedCompanyId = await authorizeCompanyAccess(event, companyId);
  if (!formId) {
    throw new RequestValidationError('formId is required');
  }

  const form = await formsRepository.getFormByCompanyIdAndFormId(authorizedCompanyId, formId);
  if (!form) {
    throw new ResourceNotFoundError('Resource not found');
  }

  return { companyId: authorizedCompanyId, formId };
}
