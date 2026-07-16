const test = require('node:test');
const assert = require('node:assert');

process.env.AUTH_API_BASE_URL = 'http://auth.test';
process.env.AUTH_KEY_FETCH_TIMEOUT_MS = '200';
process.env.AUTH_FORCED_REFRESH_RETRY_MS = '0'; // no failure cooldown in tests
delete process.env.AUTH_PUBLIC_KEY_PEM;

const { generateKeyPair, stubFetch, stubRedis } = require('./helpers');

const redisState = stubRedis();          // MUST precede requiring the manager
const publicKeyManager = require('../public-key-manager');

const keyA = generateKeyPair();
const keyB = generateKeyPair();

test.beforeEach(() => {
  publicKeyManager._resetForTests();
  redisState.store.clear();
  redisState.gets = 0;
  redisState.sets = 0;
  redisState.fail = false;
  redisState.lastSet = null;
});

test('fetches from origin once, then serves from the L1 cache', async () => {
  const fetchState = stubFetch(keyA.publicKey);
  assert.strictEqual(await publicKeyManager.getPublicKey(), keyA.publicKey);
  assert.strictEqual(await publicKeyManager.getPublicKey(), keyA.publicKey);
  assert.strictEqual(fetchState.calls, 1); // 2nd call served from L1
  assert.strictEqual(redisState.sets, 1);  // written to Redis exactly once
});

test('writes the key to Redis with the configured 5 min TTL', async () => {
  stubFetch(keyA.publicKey);
  await publicKeyManager.getPublicKey();
  assert.strictEqual(redisState.lastSet.key, 'auth:public_key');
  assert.strictEqual(redisState.lastSet.value, keyA.publicKey);
  assert.strictEqual(redisState.lastSet.opts.EX, 300);
});

test('cold process reads the shared key from Redis without an origin fetch', async () => {
  const fetchState = stubFetch(keyA.publicKey);
  await publicKeyManager.getPublicKey();   // origin fetch #1, populates Redis
  publicKeyManager._resetForTests();       // simulate a fresh worker (L1 cleared, Redis intact)
  const pem = await publicKeyManager.getPublicKey();
  assert.strictEqual(pem, keyA.publicKey);
  assert.strictEqual(fetchState.calls, 1); // served from Redis, no 2nd origin fetch
});

test('concurrent callers share a single in-flight origin fetch', async () => {
  const fetchState = stubFetch(keyA.publicKey);
  const results = await Promise.all([
    publicKeyManager.getPublicKey(),
    publicKeyManager.getPublicKey(),
    publicKeyManager.getPublicKey(),
  ]);
  assert.strictEqual(fetchState.calls, 1);
  results.forEach((pem) => assert.strictEqual(pem, keyA.publicKey));
});

test('Redis outage is non-fatal — falls back to a direct origin fetch', async () => {
  const fetchState = stubFetch(keyA.publicKey);
  redisState.fail = true;
  const pem = await publicKeyManager.getPublicKey();
  assert.strictEqual(pem, keyA.publicKey);
  assert.strictEqual(fetchState.calls, 1);
});

test('rejects a response body that is not a PEM public key', async () => {
  stubFetch('<html>502 Bad Gateway</html>');
  await assert.rejects(() => publicKeyManager.getPublicKey(), /invalid PEM/);
});

test('rejects a PEM whose BEGIN/END markers do not match', async () => {
  const mismatched = keyA.publicKey.replace('-----END PUBLIC KEY-----', '-----END RSA PUBLIC KEY-----');
  stubFetch(mismatched);
  await assert.rejects(() => publicKeyManager.getPublicKey(), /invalid PEM/);
});

test('rejects on non-2xx responses from the auth API', async () => {
  global.fetch = async () => ({ ok: false, status: 500, text: async () => 'err' });
  await assert.rejects(() => publicKeyManager.getPublicKey(), /HTTP 500/);
});

test('keeps serving the L1-cached key when a forced refresh fails', async () => {
  const fetchState = stubFetch(keyA.publicKey);
  await publicKeyManager.getPublicKey();
  fetchState.fail = true;
  await assert.rejects(() => publicKeyManager.refreshPublicKey());
  assert.strictEqual(await publicKeyManager.getPublicKey(), keyA.publicKey);
});

test('refreshOnVerificationFailure is throttled to one fetch per window', async () => {
  const fetchState = stubFetch(keyA.publicKey);
  await publicKeyManager.getPublicKey();                                   // fetch #1
  fetchState.pem = keyB.publicKey;                                          // upstream rotation
  assert.strictEqual(
    await publicKeyManager.refreshOnVerificationFailure(), keyB.publicKey,  // fetch #2
  );
  assert.strictEqual(await publicKeyManager.refreshOnVerificationFailure(), null); // throttled
  assert.strictEqual(fetchState.calls, 2);
});

test('a no-rotation refresh (same key) applies only the short cooldown, not the full window', async () => {
  const fetchState = stubFetch(keyA.publicKey);
  await publicKeyManager.getPublicKey();                 // cache keyA
  // A forced refresh while the key is UNCHANGED (e.g. a garbage-token path) returns
  // the same key and must NOT lock the full window (forcedRefreshRetryMs=0 in tests).
  assert.strictEqual(await publicKeyManager.refreshOnVerificationFailure(), keyA.publicKey);
  // So a genuine rotation immediately after is NOT blocked:
  fetchState.pem = keyB.publicKey;
  assert.strictEqual(await publicKeyManager.refreshOnVerificationFailure(), keyB.publicKey);
});

test('a FAILED forced refresh does not block the next retry for the full window', async () => {
  const fetchState = stubFetch(keyA.publicKey);
  await publicKeyManager.getPublicKey();        // cache keyA
  fetchState.fail = true;
  assert.strictEqual(await publicKeyManager.refreshOnVerificationFailure(), null); // fetch fails
  // With forcedRefreshRetryMs=0 the next attempt is allowed immediately — a
  // transient failure must NOT lock recovery for forcedRefreshMinIntervalMs.
  fetchState.fail = false;
  fetchState.pem = keyB.publicKey;              // rotation now visible
  assert.strictEqual(await publicKeyManager.refreshOnVerificationFailure(), keyB.publicKey);
});

test('aborts a hung key fetch after the configured timeout', async () => {
  global.fetch = (url, { signal }) => new Promise((resolve, reject) => {
    signal.addEventListener('abort', () => reject(new Error('aborted')));
  });
  await assert.rejects(() => publicKeyManager.getPublicKey(), /aborted/);
});
