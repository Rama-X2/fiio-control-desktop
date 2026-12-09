import test from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, privateDecrypt, constants } from 'node:crypto';
import { mkdtemp, rm, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { encrypt, decrypt, requestKey } from '../app/cloud/crypto';
import { OfficialHttp } from '../app/cloud/http';
import { PeqClient } from '../app/cloud/peq';
import { SyncService } from '../app/cloud/sync';
import { AuthVault } from '../app/cloud/vault';
import { AuthService } from '../app/cloud/auth';
test('RSA PKCS1 key wrapping contains 32 ASCII hex bytes; concurrent AES responses remain correlated', async () => {
  const pair = generateKeyPairSync('rsa', { modulusLength: 2048 }); const keys = new Set<string>();
  const http = new OfficialHttp(async (_url, init) => {
    const body = JSON.parse(init!.body as string); const block = privateDecrypt({ key: pair.privateKey, padding: constants.RSA_NO_PADDING }, Buffer.from(body.cipherSign, 'base64'));
    assert.equal(block[0], 0); assert.equal(block[1], 2); const separator = block.indexOf(0, 2); assert.ok(separator >= 10); const key = block.subarray(separator + 1).toString(); assert.match(key, /^[a-f0-9]{32}$/); keys.add(key);
    const payload = decrypt(key, body.cipherText); return new Response(JSON.stringify({ code: 200, data: encrypt(key, payload) }));
  });
  const client = new PeqClient(http, pair.publicKey.export({ format: 'pem', type: 'spki' }).toString());
  const results = await Promise.all([client.request('personal', { id: 1 }), client.request('official', { id: 2 })]); assert.deepEqual(results, [{ id: 1 }, { id: 2 }]); assert.equal(keys.size, 2);
  assert.throws(() => decrypt(requestKey(), 'not ciphertext'));
});
test('offline captcha never invents challenge/session; vault refuses plaintext fallback', async () => {
  const dir = await mkdtemp(join('build/', 'vault-test-')); const path = join(dir, 'vault');
  const vault = new AuthVault(path, { available: async () => false, encrypt: async () => { throw new Error('unavailable'); }, decrypt: async () => { throw new Error('unavailable'); } });
  const auth = new AuthService(new OfficialHttp(async () => { throw new Error('offline'); }), vault);
  try { await auth.initialize(); await assert.rejects(auth.captcha(), /network-unavailable/); assert.deepEqual(auth.identity, { name: 'User', status: 'signed-out' }); await assert.rejects(vault.write({ accessToken: 'test-only' }), /secure-storage-unavailable/); await assert.rejects(readFile(path)); } finally { await rm(dir, { recursive: true }); }
});
test('uncertain cloud create is persisted for reconciliation, never blindly retried, account caches isolated', async () => {
  const dir = await mkdtemp(join('build/', 'sync-test-')); let calls = 0;
  const client = { request: async () => { calls++; throw new Error('network-unavailable'); } } as unknown as PeqClient;
  const a = new SyncService(dir, 'account-a', client); const b = new SyncService(dir, 'account-b', client);
  try { await a.enqueue('create', { peqList: [] }); const first = await a.flush(); assert.equal(first[0]!.status, 'reconcile-required'); await a.flush(); assert.equal(calls, 1); assert.equal((await b.listOutbox()).length, 0); const restarted = new SyncService(dir, 'account-a', client); await restarted.flush(); assert.equal(calls, 1); } finally { await rm(dir, { recursive: true }); }
});
