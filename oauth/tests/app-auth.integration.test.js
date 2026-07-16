const test = require('node:test');
const assert = require('node:assert');

process.env.AUTH_API_BASE_URL = 'http://auth.test';
delete process.env.AUTH_PUBLIC_KEY_PEM;

const { generateKeyPair, signToken, stubFetch, stubRedis } = require('./helpers');

// Stub Redis (maintenance gate, rate limiter, AND the auth key cache) and the
// auth API BEFORE the app is required.
stubRedis();
const keyA = generateKeyPair();
const realFetch = global.fetch;   // capture the real fetch for the test client first
stubFetch(keyA.publicKey);        // then point the app's key manager at the stub

const app = require('../../app');

let server;
let baseUrl;

test.before(() => new Promise((resolve) => {
  server = app.listen(0, () => {
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    resolve();
  });
}));

test.after(() => new Promise((resolve) => server.close(resolve)));

const call = (method, path, { token, body } = {}) => realFetch(`${baseUrl}${path}`, {
  method,
  headers: {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  },
  ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
});

test('GET /api/ping stays public', async () => {
  const res = await call('GET', '/api/ping');
  assert.strictEqual(res.status, 200);
});

test('school route without a token → 401', async () => {
  const res = await call('POST', '/api/v1/states/24/schools/teacher-attendance/bulk', { body: [] });
  assert.strictEqual(res.status, 401);
});

test('school route with a valid central token reaches the handler (400 from Joi, not 401/403)', async () => {
  const token = signToken(keyA.privateKey, { state_id: '24' });
  const res = await call('POST', '/api/v1/states/24/schools/teacher-attendance/bulk', { token, body: [] });
  assert.strictEqual(res.status, 400); // empty array fails schema .min(1) — auth passed, no DB touched
  const body = await res.json();
  assert.strictEqual(body.error, 'invalid_request_body');
});

test('school route with a token for another state → 403 access_denied', async () => {
  const token = signToken(keyA.privateKey, { state_id: '25' });
  const res = await call('POST', '/api/v1/states/24/schools/teacher-attendance/bulk', { token, body: [] });
  assert.strictEqual(res.status, 403);
  const body = await res.json();
  assert.strictEqual(body.error, 'access_denied');
});

test('assessment route with a valid central token reaches the handler', async () => {
  const token = signToken(keyA.privateKey, { state_id: '24' });
  const res = await call('POST', '/api/v1/states/24/assessments/register', { token, body: {} });
  assert.strictEqual(res.status, 400); // missing required fields — auth passed
});

test('POST /oauth/token no longer exists (self-issued auth removed)', async () => {
  const res = await call('POST', '/oauth/token', { body: { grant_type: 'client_credentials' } });
  assert.strictEqual(res.status, 404);
});
