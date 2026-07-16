const test = require('node:test');
const assert = require('node:assert');

// Env must be set BEFORE requiring config — it reads process.env at require time.
process.env.AUTH_API_BASE_URL = 'http://auth.test';
delete process.env.AUTH_PUBLIC_KEY_PATH;
delete process.env.AUTH_PUBLIC_KEY_PEM;
delete process.env.AUTH_KEY_FETCH_TIMEOUT_MS;
delete process.env.AUTH_KEY_REDIS_TTL_SECONDS;
delete process.env.AUTH_LOCAL_CACHE_TTL_MS;
delete process.env.AUTH_KEY_RETRY_DELAY_MS;
delete process.env.AUTH_FORCED_REFRESH_MIN_INTERVAL_MS;
delete process.env.AUTH_FORCED_REFRESH_RETRY_MS;

const config = require('../../config');

test('config.auth reads the base URL from env', () => {
  assert.strictEqual(config.auth.baseUrl, 'http://auth.test');
});

test('config.auth applies documented defaults', () => {
  assert.strictEqual(config.auth.publicKeyPath, '/public-key-read');
  assert.strictEqual(config.auth.staticPublicKey, null);
  assert.strictEqual(config.auth.keyFetchTimeoutMs, 5000);
  assert.strictEqual(config.auth.redisTtlSeconds, 300); // 5 min shared Redis cache
  assert.strictEqual(config.auth.localCacheTtlMs, 60000); // 60s per-process L1
  assert.strictEqual(config.auth.keyRetryDelayMs, 30000);
  assert.strictEqual(config.auth.forcedRefreshMinIntervalMs, 60000);
  assert.strictEqual(config.auth.forcedRefreshRetryMs, 2000);
});
