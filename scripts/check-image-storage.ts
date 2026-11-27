import { env } from '../server/runtime.ts';

try {
  await env.BUCKET.verifyWritable();
  console.log('BARAFORT image storage: preflight passed.');
} catch (error) {
  const code = (error as NodeJS.ErrnoException)?.code;
  // Never print object paths, owner keys, payloads, or environment variables.
  const reason = code && /^(EACCES|EPERM|EROFS|ENOSPC|EDQUOT|ENOENT|EIO)$/.test(code) ? code : 'INTEGRITY_OR_CONFIGURATION';
  console.error('BARAFORT image storage: preflight failed (' + reason + '). Check the private objects volume as the service UID.');
  process.exitCode = 1;
}
