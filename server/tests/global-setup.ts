import 'dotenv/config';
import { execSync } from 'node:child_process';

/** Apply migrations to the test database once before the suite runs. */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) throw new Error('TEST_DATABASE_URL is not set (see .env.example)');
  try {
    execSync('npx prisma migrate deploy', { stdio: 'pipe', env: { ...process.env, DATABASE_URL: url } });
  } catch (err) {
    const output = String((err as { stdout?: Buffer }).stdout ?? '') + String((err as { stderr?: Buffer }).stderr ?? '');
    if (output.includes('P1001')) {
      throw new Error(
        `Cannot reach the test database (${new URL(url).host}).\n` +
          'Start PostgreSQL first, e.g. run "npm run db:local" in another terminal and leave it open.',
      );
    }
    throw new Error(`Migrating the test database failed:\n${output}`);
  }
}
