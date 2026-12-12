import z from 'zod';
import { authGateway } from '../../../adapters/auth/index.js';
import { functionWrapper } from '../../../utils/functionWrapper.js';

const changePasswordConfirmationCodeSchema = z.object({
  email: z.email({message: 'Invalid email format.'}),
});

export const handler = functionWrapper('changePasswordConfirmationCode', async ({ event, logger }) => {
  logger.info('Change password confirmation code process started');
  const { email } = changePasswordConfirmationCodeSchema.parse(JSON.parse(event.body || ''));

  logger.info({ message: 'Password reset input validation successful' });
  await authGateway.changePasswordConfirmationCode(email);

  logger.info({ message: 'Password reset confirmation code sent successfully' });
  return {
    statusCode: 200,
    body: JSON.stringify({ data: { user: { email } } })
  };
});