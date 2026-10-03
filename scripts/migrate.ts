import { resolve } from 'node:path';
import { env } from '../server/runtime.ts';
import { migrate } from '../server/sqlite.ts';

try {
  migrate(env.DB, resolve(process.env.BAARA_MIGRATIONS_DIR || 'drizzle'));
  const check = await env.DB.prepare('PRAGMA integrity_check').first<{ integrity_check: string }>();
  if (check?.integrity_check !== 'ok') throw new Error('Database integrity check failed');
  console.log('BARAFORT schema and integrity verified.');
} finally { env.DB.close(); }

