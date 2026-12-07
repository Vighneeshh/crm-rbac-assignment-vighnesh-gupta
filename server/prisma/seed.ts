import { PrismaClient } from '@prisma/client';
import { seed, DEMO_PASSWORD } from './seed-data';

const prisma = new PrismaClient();

seed(prisma)
  .then(() => console.log(`Seeded demo data. All demo users use the password: ${DEMO_PASSWORD}`))
  .catch((err) => {
    console.error(err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
