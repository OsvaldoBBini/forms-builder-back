import { authGateway } from '../../../adapters/auth/index.js';
import { functionWrapper } from '../../../utils/functionWrapper.js';

export const handler = functionWrapper('getProfile', async ({ event, logger }) => {
  const userId = event.requestContext.authorizer?.jwt.claims.sub;

  const attributes = await authGateway.getUserInfos(userId);
  logger.info({ message: 'User profile retrieved', userId });

  return {
    statusCode: 200,
    body: JSON.stringify({ data: attributes }),
  };
});