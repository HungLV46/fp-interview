/**
 * Prints a bearer token issued by the challenge's vendored mock (valid for 1 hour). The API has no login
 * route (ADR-0012).
 *   TOKEN=$(pnpm --silent auth:token)
 *   pnpm --silent auth:token --email jane@example.com
 */
import { parseArgs } from 'node:util';
import { login } from '../src/modules/auth/infrastructure/vendor/mock-auth';

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { email: { type: 'string', default: 'jane@example.com' } },
  });
  const { token } = await login(values.email, 'mock');
  console.log(token);
}

void main();
