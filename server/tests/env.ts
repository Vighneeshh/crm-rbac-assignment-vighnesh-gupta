// Point Prisma at the test database BEFORE anything imports it.
import 'dotenv/config';

if (!process.env.TEST_DATABASE_URL) throw new Error('TEST_DATABASE_URL is not set (see .env.example)');
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
