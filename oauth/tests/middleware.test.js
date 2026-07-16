const test = require('node:test');
const assert = require('node:assert');
const jwt = require('jsonwebtoken');

process.env.AUTH_API_BASE_URL = 'http://auth.test';
delete process.env.AUTH_PUBLIC_KEY_PEM;

const {
  generateKeyPair, signToken, forgeHs256Token, stubFetch, stubRedis, makeRes,
} = require('./helpers');

const redisState = stubRedis();          // MUST precede requiring the middleware
const publicKeyManager = require('../public-key-manager');
const { authenticateToken } = require('../middleware');

const keyA = generateKeyPair();
const keyB = generateKeyPair();

const makeReq = (token, stateId = '24') => ({
  headers: token ? { authorization: `Bearer ${token}` } : {},
  params: { stateId },
});

const run = async (req) => {
  const res = makeRes();
  let nextCalled = false;
  await authenticateToken(req, res, () => { nextCalled = true; });
  return { res, nextCalled };
};

// Clear BOTH the manager's in-memory cache and the shared Redis store between
// tests — otherwise a key cached by an earlier test leaks into the 503 case.
test.beforeEach(() => {
  publicKeyManager._resetForTests();
  redisState.store.clear();
  redisState.fail = false;
});

test('accepts a valid RS256 token for the matching state', async () => {
  stubFetch(keyA.publicKey);
  const req = makeReq(signToken(keyA.privateKey, { state_id: '24' }), '24');
  const { res, nextCalled } = await run(req);
  assert.strictEqual(nextCalled, true);
  assert.strictEqual(res.statusCode, null);
  assert.deepStrictEqual(req.user, { sub: 'user-uuid-1', stateId: '24' });
});

test('normalizes a numeric state_id claim (5 matches route param "05")', async () => {
  stubFetch(keyA.publicKey);
  const { nextCalled } = await run(makeReq(signToken(keyA.privateKey, { state_id: 5 }), '05'));
  assert.strictEqual(nextCalled, true);
});

test('maps the real central-auth token shape (user_id claim, numeric state_id) to req.user', async () => {
  stubFetch(keyA.publicKey);
  // Live token shape verified against the auth service: no `sub`, id in `user_id`, numeric state_id.
  const token = jwt.sign(
    { user_id: 'uid-9', state_id: 1 },
    keyA.privateKey,
    { algorithm: 'RS256', expiresIn: '1h' },
  );
  const req = makeReq(token, '01');
  const { res, nextCalled } = await run(req);
  assert.strictEqual(nextCalled, true);
  assert.strictEqual(res.statusCode, null);
  assert.deepStrictEqual(req.user, { sub: 'uid-9', stateId: '01' });
});

test('401 when the Authorization header is missing', async () => {
  stubFetch(keyA.publicKey);
  const { res, nextCalled } = await run(makeReq(null));
  assert.strictEqual(nextCalled, false);
  assert.strictEqual(res.statusCode, 401);
});

test('403 for a token signed by an unknown key', async () => {
  stubFetch(keyA.publicKey);
  const { res } = await run(makeReq(signToken(keyB.privateKey, { state_id: '24' })));
  assert.strictEqual(res.statusCode, 403);
});

test('a malformed/garbage token is rejected with 403', async () => {
  stubFetch(keyA.publicKey);
  const { res } = await run(makeReq('not.a.jwt', '24')); // 'jwt malformed' → JsonWebTokenError → 403
  assert.strictEqual(res.statusCode, 403);
});

test('403 for an expired token', async () => {
  stubFetch(keyA.publicKey);
  const expired = signToken(keyA.privateKey, { state_id: '24' }, { expiresIn: '-1h' });
  const { res } = await run(makeReq(expired));
  assert.strictEqual(res.statusCode, 403);
});

test('403 for an HS256 token signed with the public key (algorithm confusion)', async () => {
  stubFetch(keyA.publicKey);
  const forged = forgeHs256Token({ sub: 'x', state_id: '24' }, keyA.publicKey);
  const { res } = await run(makeReq(forged));
  assert.strictEqual(res.statusCode, 403);
});

test('403 access_denied when the token state does not match the route state', async () => {
  stubFetch(keyA.publicKey);
  const { res } = await run(makeReq(signToken(keyA.privateKey, { state_id: '25' }), '24'));
  assert.strictEqual(res.statusCode, 403);
  assert.deepStrictEqual(res.body, { error: 'access_denied' });
});

test('403 access_denied when the token has no state_id claim', async () => {
  stubFetch(keyA.publicKey);
  const token = jwt.sign({ sub: 'user-1' }, keyA.privateKey, { algorithm: 'RS256', expiresIn: '1h' });
  const { res } = await run(makeReq(token, '24'));
  assert.strictEqual(res.statusCode, 403);
  assert.deepStrictEqual(res.body, { error: 'access_denied' });
});

test('503 auth_unavailable when no public key can be fetched (fail closed)', async () => {
  const fetchState = stubFetch(keyA.publicKey);
  fetchState.fail = true;
  const { res } = await run(makeReq(signToken(keyA.privateKey, { state_id: '24' })));
  assert.strictEqual(res.statusCode, 503);
  assert.deepStrictEqual(res.body, { error: 'auth_unavailable' });
});

test('recovers transparently after the auth service rotates its key pair', async () => {
  const fetchState = stubFetch(keyA.publicKey);
  await publicKeyManager.getPublicKey();       // old key cached (L1 + Redis)
  fetchState.pem = keyB.publicKey;             // rotation upstream
  const { nextCalled } = await run(makeReq(signToken(keyB.privateKey, { state_id: '24' })));
  assert.strictEqual(nextCalled, true);        // one throttled forced refresh, then verified
});
