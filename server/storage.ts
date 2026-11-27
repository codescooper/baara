import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rename, unlink, writeFile, lstat, readdir, open, access } from 'node:fs/promises';
import { constants } from 'node:fs';
import { resolve, join } from 'node:path';
import { withKeyLock } from './locks.ts';

const MAX_BYTES = 8 * 1024 * 1024;
const allowedTypes = new Set(['image/jpeg', 'image/png', 'image/webp']);
function keyHash(key: string) {
  if (!key || key.length > 512 || key.includes('\\') || /[\x00-\x1f]/.test(key)
      || key.split('/').some(s => !s || s === '.' || s === '..')) throw new Error('Invalid object key');
  return createHash('sha256').update(key).digest('hex');
}
export class LocalBucket {
  readonly root: string;
  constructor(root: string) { this.root = resolve(root); }
  // Called before the VPS starts serving, as the real service UID and on its actual volume.
  async verifyWritable() {
    await this.directory();
    await access(this.root, constants.R_OK | constants.W_OK | constants.X_OK);
    const entries = await readdir(this.root);
    if (entries.length > 50000) throw new Error('storage_capacity_check_required');
    for (const entry of entries) {
      if (!/^[a-f0-9]{64}\.object$/.test(entry)) continue;
      const path = join(this.root, entry);
      const info = await lstat(path);
      if (!info.isFile() || info.isSymbolicLink()) throw new Error('Unsafe object file');
      await access(path, constants.R_OK);
    }
    const key = '__storage_preflight__/' + randomUUID();
    // A synthetic private object only: no merchant data or product record is created.
    try {
      const sample = new Blob(['BARAFORT storage preflight'], { type: 'image/png' });
      await this.put(key, sample, { httpMetadata: { contentType: 'image/png' } });
      const stored = await this.get(key);
      if (!stored || await new Response(stored.body).text() !== 'BARAFORT storage preflight') throw new Error('storage_probe_failed');
    } finally {
      await this.delete(key);
    }
  }
  async putWithQuota(prefix: string, key: string, input: Blob, limits: { bytes: number; count: number }, options?: { httpMetadata?: { contentType?: string } }) {
    keyHash(prefix); keyHash(key);
    if (!key.startsWith(prefix + '/')) throw new Error('Invalid quota namespace');
    return withKeyLock(`bucket:${this.root}:${prefix}`, async () => {
      await this.directory();
      let count = 0; let bytes = 0;
      const names = await readdir(this.root);
      if (names.length > 50000) throw new Error('storage_capacity_check_required');
      for (const name of names) {
        if (!/^[a-f0-9]{64}\.object$/.test(name)) continue;
        const path = join(this.root, name);
        const info = await lstat(path);
        if (!info.isFile() || info.isSymbolicLink()) throw new Error('Unsafe object file');
        const handle = await open(path, 'r');
        try {
          const header = Buffer.alloc(2048);
          const read = await handle.read(header, 0, header.length, 0);
          const end = header.subarray(0, read.bytesRead).indexOf(10);
          if (end < 0) throw new Error('Invalid object metadata');
          const meta = JSON.parse(header.subarray(0, end).toString('utf8'));
          if (typeof meta.key !== 'string' || !Number.isSafeInteger(meta.size) || meta.size < 0) throw new Error('Invalid object metadata');
          if (meta.key.startsWith(prefix + '/') && meta.key !== key) { count++; bytes += info.size - end - 1; }
        } finally { await handle.close(); }
      }
      if (count + 1 > limits.count || bytes + input.size > limits.bytes) throw new Error('shop_storage_quota');
      return this.put(key, input, options);
    });
  }
  private async directory() {
    await mkdir(this.root, { recursive: true, mode: 0o700 });
    const info = await lstat(this.root);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new Error('Unsafe object directory');
  }
  async put(key: string, input: ArrayBuffer | ReadableStream | Blob, options?: { httpMetadata?: { contentType?: string } }) {
    const id = keyHash(key);
    const contentType = options?.httpMetadata?.contentType ?? 'application/octet-stream';
    if (!allowedTypes.has(contentType)) throw new Error('Unsupported object content type');
    const stream = input instanceof ReadableStream ? input : new Blob([input]).stream();
    const reader = stream.getReader();
    const chunks: Buffer[] = []; let length = 0;
    try {
      while (true) {
        const item = await reader.read(); if (item.done) break;
        const bytes = Buffer.from(item.value); length += bytes.length;
        if (length > MAX_BYTES) throw new Error('Object too large');
        chunks.push(bytes);
      }
    } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
    if (!length) throw new Error('Empty object');
    const body = Buffer.concat(chunks);
    const sha256 = createHash('sha256').update(body).digest('hex');
    // Single atomically replaced envelope: metadata cannot get out of sync with bytes.
    const header = Buffer.from(JSON.stringify({ key, contentType, sha256, size: length, version: 1 }) + '\n');
    await this.directory();
    const target = join(this.root, id + '.object');
    const temp = join(this.root, id + '.' + randomUUID() + '.tmp');
    try { await writeFile(temp, Buffer.concat([header, body]), { mode: 0o600, flag: 'wx' }); await rename(temp, target); }
    finally { await unlink(temp).catch(error => { if (error.code !== 'ENOENT') throw error; }); }
    return { key, size: length, httpEtag: `"${sha256}"` };
  }
  async get(key: string) {
    const path = join(this.root, keyHash(key) + '.object');
    await this.directory();
    let packed: Buffer;
    try {
      const info = await lstat(path);
      if (!info.isFile() || info.isSymbolicLink() || info.size > MAX_BYTES + 2048) throw new Error('Unsafe object file');
      packed = await readFile(path);
    } catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error; }
    const end = packed.indexOf(10);
    if (end < 0 || end > 2048) throw new Error('Invalid object metadata');
    const meta = JSON.parse(packed.subarray(0, end).toString('utf8'));
    const bytes = packed.subarray(end + 1);
    if (meta.version !== 1 || meta.key !== key || meta.size !== bytes.length || !allowedTypes.has(meta.contentType)
      || meta.sha256 !== createHash('sha256').update(bytes).digest('hex')) throw new Error('Object integrity failure');
    return { body: new Blob([new Uint8Array(bytes)]).stream(), httpEtag: `"${meta.sha256}"`, httpMetadata: { contentType: String(meta.contentType) } };
  }
  async delete(key: string) {
    await this.directory();
    await unlink(join(this.root, keyHash(key) + '.object')).catch(error => { if (error.code !== 'ENOENT') throw error; });
  }
}

