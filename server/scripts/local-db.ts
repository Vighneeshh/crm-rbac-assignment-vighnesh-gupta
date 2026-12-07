/**
 * Optional helper for machines without PostgreSQL installed.
 * Downloads nothing at runtime: the `embedded-postgres` dev dependency ships
 * real PostgreSQL binaries for the current OS. Data lives in server/.pgdata.
 *
 * Usage: npm run db:local   (leave it running, then use DATABASE_URL from .env.example)
 */
import EmbeddedPostgres from 'embedded-postgres';
import fs from 'node:fs';
import path from 'node:path';

const dataDir = path.resolve(__dirname, '..', '.pgdata');
const port = Number(process.env.LOCAL_PG_PORT ?? 5433);

async function main() {
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: 'postgres',
    password: 'postgres',
    port,
    persistent: true,
  });

  const firstRun = !fs.existsSync(path.join(dataDir, 'PG_VERSION'));
  if (firstRun) await pg.initialise();
  await pg.start();

  for (const db of ['crm_rbac', 'crm_rbac_test']) {
    try {
      await pg.createDatabase(db);
      console.log(`Created database ${db}`);
    } catch {
      /* already exists */
    }
  }

  console.log(`PostgreSQL running on postgresql://postgres:postgres@localhost:${port}/crm_rbac`);
  console.log('Press Ctrl+C to stop.');

  const stop = async () => {
    await pg.stop();
    process.exit(0);
  };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
