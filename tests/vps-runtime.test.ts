import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, readFile, readdir, writeFile, chmod } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import { LocalDatabase, migrate } from '../server/sqlite.ts';
import { LocalBucket } from '../server/storage.ts';
import { hashPassword, hashSessionToken, secureEqual } from '../app/lib/auth-crypto.ts';
import { geniusPayConfigured, createGeniusPayCheckout, verifyGeniusPayWebhook } from '../app/lib/geniuspay.ts';

test('D1 compatibility: parameters, first, all, raw, write metadata and atomic rollback', async () => {
  const db = new LocalDatabase(':memory:');
  try {
    db.connection.exec('CREATE TABLE sample(id INTEGER PRIMARY KEY, label TEXT UNIQUE, flag INTEGER)');
    const insert = db.prepare('INSERT INTO sample(label,flag) VALUES(?,?)');
    const payload = "x'); DROP TABLE sample; --";
    const result = await insert.bind(payload, true).run();
    assert.equal(result.meta.changes, 1);
    assert.equal(result.meta.last_row_id, 1);
    assert.equal((await db.prepare('SELECT label FROM sample').first<{ label: string }>())?.label, payload);
    assert.equal(await db.prepare('SELECT 1 WHERE 0').first(), null);
    assert.deepEqual(await db.prepare('SELECT id,flag FROM sample').raw(), [[1, 1]]);
    await assert.rejects(db.batch([insert.bind('new', false), insert.bind(payload, false)]));
    assert.equal((await db.prepare('SELECT * FROM sample').all()).results.length, 1);
    const batch = await db.batch([insert.bind('second', 0), db.prepare('SELECT COUNT(*) AS n FROM sample')]);
    assert.equal(batch[1].results[0].n, 2);
    assert.throws(() => insert.bind({ untrusted: 'object' }, 1));
  } finally { db.close(); }
});

test('versioned real schema applies once and detects migration drift', async () => {
  const db = new LocalDatabase(':memory:');
  try {
    const migrationCount = (await readdir(resolve('drizzle'))).filter((name) => name.endsWith('.sql')).length;
    migrate(db, resolve('drizzle'));
    migrate(db, resolve('drizzle'));
    assert.equal((await db.prepare('SELECT COUNT(*) AS n FROM awema_schema_migrations').first<{ n: number }>())?.n, migrationCount);
    assert.equal((await db.prepare('PRAGMA integrity_check').first<{ integrity_check: string }>())?.integrity_check, 'ok');
    const firstName = '0000_crazy_marten_broadcloak';
    const firstSql = await readFile(resolve('drizzle', `${firstName}.sql`), 'utf8');
    const canonicalHash = createHash('sha256').update(firstSql.replace(/\r\n?/g, '\n')).digest('hex');
    const windowsHash = createHash('sha256').update(firstSql.replace(/\r\n?/g, '\n').replace(/\n/g, '\r\n')).digest('hex');
    db.connection.prepare('UPDATE awema_schema_migrations SET sha256 = ? WHERE name = ?').run(windowsHash, firstName);
    migrate(db, resolve('drizzle'));
    assert.equal(db.connection.prepare('SELECT sha256 FROM awema_schema_migrations WHERE name = ?').get(firstName)?.sha256, windowsHash);
    assert.notEqual(windowsHash, canonicalHash);
    db.connection.exec("UPDATE awema_schema_migrations SET sha256='changed' WHERE name LIKE '0000_%'");
    assert.throws(() => migrate(db, resolve('drizzle')), /checksum mismatch/);
  } finally { db.close(); }
});

test('private local bucket: owner isolation, metadata, replacement, deletion and traversal refusal', async () => {
  const root = await mkdtemp(join(tmpdir(), 'barafort-bucket-'));
  const bucket = new LocalBucket(root);
  try {
    const key = 'product-images/owner-a/one';
    await bucket.put(key, new Blob(['first']), { httpMetadata: { contentType: 'image/png' } });
    assert.equal(await bucket.get('product-images/owner-b/one'), null);
    let object = await bucket.get(key);
    assert.equal(object?.httpMetadata.contentType, 'image/png');
    assert.equal(await new Response(object!.body).text(), 'first');
    await bucket.put(key, new Blob(['replacement']), { httpMetadata: { contentType: 'image/webp' } });
    object = await bucket.get(key);
    assert.equal(await new Response(object!.body).text(), 'replacement');
    for (const invalid of ['../secret', '/absolute', 'a/../b', 'a\\b', 'a//b']) await assert.rejects(bucket.get(invalid));
    await assert.rejects(bucket.put('safe', new Blob(['<script>']), { httpMetadata: { contentType: 'text/html' } }));
    const files = await readdir(root);
    assert.equal(files.length, 1);
    const path = join(root, files[0]);
    const bytes = await readFile(path); bytes[bytes.length - 1] ^= 1; await writeFile(path, bytes);
    await assert.rejects(bucket.get(key), /integrity/);
    await bucket.delete(key); assert.equal(await bucket.get(key), null);
    await bucket.delete(key);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('local password/session hashing remains compatible; payment disabled even with credentials', async () => {
  const hash = await hashPassword('fixture-password', '00112233445566778899aabbccddeeff');
  assert.equal(hash.length, 64);
  assert.equal(secureEqual(hash, await hashPassword('fixture-password', '00112233445566778899aabbccddeeff')), true);
  assert.equal(secureEqual(hash, await hashPassword('wrong-password', '00112233445566778899aabbccddeeff')), false);
  assert.notEqual(await hashSessionToken('fixture-token'), 'fixture-token');
  delete process.env.BAARA_PAYMENTS_ENABLED;
  process.env.GENIUSPAY_API_KEY = 'fixture'; process.env.GENIUSPAY_API_SECRET = 'fixture';
  assert.equal(geniusPayConfigured(), false);
  await assert.rejects(createGeniusPayCheckout({ transactionId: 'fixture', ownerId: 'fixture', customerName: 'fixture', customerEmail: 'fixture@example.invalid', origin: 'https://example.invalid' }), /DISABLED/);
  assert.equal(await verifyGeniusPayWebhook('{}', 'fixture', '0'), false);
});

test('image storage preflight reads existing objects and preserves them without leaving a probe', async () => {
  const root = await mkdtemp(join(tmpdir(), 'barafort-storage-check-'));
  try {
    const bucket = new LocalBucket(join(root, 'objects'));
    const key = 'product-images/fixture/one';
    await bucket.put(key,new Blob(['fixture']),{httpMetadata:{contentType:'image/png'}});
    const before = await readdir(bucket.root);
    await bucket.verifyWritable();
    assert.deepEqual(await readdir(bucket.root),before);
    const object = await new LocalBucket(bucket.root).get(key);
    assert.equal(await new Response(object!.body).text(),'fixture');
    const invalid = join(root,'obstructed');
    await writeFile(invalid,'fixture');
    await assert.rejects(new LocalBucket(invalid).verifyWritable());
  } finally { await rm(root,{recursive:true,force:true}); }
});

test('image preflight refuses a volume inaccessible to the service UID', {
  skip: process.platform === 'win32' || process.getuid?.() === 0,
}, async () => {
  const root = await mkdtemp(join(tmpdir(), 'barafort-storage-permissions-'));
  const bucket = new LocalBucket(root);
  try {
    await chmod(root, 0o000);
    await assert.rejects(bucket.verifyWritable(), {code:'EACCES'});
  } finally {
    await chmod(root, 0o700);
    await rm(root,{recursive:true,force:true});
  }
});
