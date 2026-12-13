import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseEnv } from 'node:util';
import { PrismaClient } from '@prisma/client';
import Redis from 'ioredis';

/** Migrates the dedicated test database, wipes it and clears this environment's queues. */
export default async function globalSetup(): Promise<void> {
  const env = parseEnv(readFileSync(resolve(__dirname, '../.env.test'), 'utf8')) as Record<string, string>;
  if (!/\/little_moments_test(\?|$)/.test(env.DATABASE_URL)) {
    throw new Error('Refusing to run e2e tests against a database other than little_moments_test');
  }
  execSync('npx prisma migrate deploy', {
    cwd: resolve(__dirname, '..'),
    env: { ...process.env, DATABASE_URL: env.DATABASE_URL },
    stdio: 'pipe',
  });

  const prisma = new PrismaClient({ datasourceUrl: env.DATABASE_URL });
  const tables = await prisma.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (tables.length) {
    await prisma.$executeRawUnsafe(`TRUNCATE ${tables.map((t) => `"${t.tablename}"`).join(', ')} CASCADE`);
  }
  await prisma.$disconnect();

  const redis = new Redis(env.REDIS_URL);
  const keys = await redis.keys(`${env.REDIS_PREFIX}:*`);
  if (keys.length) await redis.del(...keys);
  await redis.quit();
}
