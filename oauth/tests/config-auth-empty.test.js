const test = require('node:test');
const assert = require('node:assert');

// An env var that is PRESENT but empty (e.g. `AUTH_KEY_FETCH_TIMEOUT_MS=` in .env)
// must fall back to the default, not become NaN. `??` only guards null/undefined,
// so this exercises the intEnv() helper. Set BEFORE requiring config.
process.env.AUTH_API_BASE_URL = 'http://auth.test';
process.env.AUTH_KEY_FETCH_TIMEOUT_MS = '';
process.env.AUTH_KEY_REDIS_TTL_SECONDS = '';
process.env.AUTH_LOCAL_CACHE_TTL_MS = 'not-a-number';

const config = require('../../config');

test('empty / non-numeric auth env vars fall back to defaults (never NaN)', () => {
  assert.strictEqual(config.auth.keyFetchTimeoutMs, 5000);
  assert.strictEqual(config.auth.redisTtlSeconds, 300);
  assert.strictEqual(config.auth.localCacheTtlMs, 60000);
  assert.ok(!Number.isNaN(config.auth.keyFetchTimeoutMs));
});
