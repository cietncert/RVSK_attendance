require('dotenv').config();

// parseInt that falls back to `fallback` for unset OR non-numeric env values
// (e.g. an empty string, which `??` does NOT catch → would otherwise yield NaN).
const intEnv = (value, fallback) => {
  const n = parseInt(value, 10);
  return Number.isNaN(n) ? fallback : n;
};

module.exports = {
  environment: process.env.NODE_ENV,
  maxPastAcademicYears: parseInt(process.env.MAX_PAST_ACADEMIC_YEARS, 10),
  server: {
    port: parseInt(process.env.SERVER_PORT, 10),
  },
  redis: {
    host: process.env.REDIS_HOST,
    port: process.env.REDIS_PORT,
    // TLS on for managed Redis (rediss://); off for plaintext dev Redis.
    tls: process.env.REDIS_TLS === 'true',
  },
  auth: {
    baseUrl: process.env.AUTH_API_BASE_URL,
    publicKeyPath: process.env.AUTH_PUBLIC_KEY_PATH ?? '/public-key-read',
    // Emergency pin: set AUTH_PUBLIC_KEY_PEM (with \n for newlines) to skip fetching entirely.
    staticPublicKey: process.env.AUTH_PUBLIC_KEY_PEM
      ? process.env.AUTH_PUBLIC_KEY_PEM.replace(/\\n/g, '\n')
      : null,
    keyFetchTimeoutMs: intEnv(process.env.AUTH_KEY_FETCH_TIMEOUT_MS, 5000),
    redisTtlSeconds: intEnv(process.env.AUTH_KEY_REDIS_TTL_SECONDS, 300),
    localCacheTtlMs: intEnv(process.env.AUTH_LOCAL_CACHE_TTL_MS, 60000),
    keyRetryDelayMs: intEnv(process.env.AUTH_KEY_RETRY_DELAY_MS, 30000),
    forcedRefreshMinIntervalMs: intEnv(process.env.AUTH_FORCED_REFRESH_MIN_INTERVAL_MS, 60000),
    // Shorter cooldown applied after a FAILED forced refresh, so a transient error
    // during a key rotation is retried within seconds instead of being blocked for
    // the full forcedRefreshMinIntervalMs window.
    forcedRefreshRetryMs: intEnv(process.env.AUTH_FORCED_REFRESH_RETRY_MS, 2000),
  },
  postgres: {
    user: process.env.POSTGRES_USER,
    password: process.env.POSTGRES_PASSWORD,
    host: process.env.POSTGRES_HOST,
    port: process.env.POSTGRES_PORT,
    database: process.env.POSTGRES_DATABASE,
  },
  fetchDataConfig:{
    dataApiKey: process.env.DATA_API_KEY,
    maxLimit:  parseInt(process.env.MAX_RESPONSE_LIMIT ?? 1000,10),
    maxRequestCount: parseInt(process.env.MAX_REQUEST_COUNT ?? 100,10),
    rateLimitWindow: parseInt(process.env.RATE_LIMIT_WINDOW ?? 60000,10),
    rvskEncryptionKey: process.env.RVSK_ENCRYPTION_KEY,
  },
  rvskReplica: {
    user: process.env.RVSK_REPLICA_USER,
    password: process.env.RVSK_REPLICA_PASSWORD,
    host: process.env.RVSK_REPLICA_HOST,
    port: process.env.RVSK_REPLICA_PORT,
    database: process.env.RVSK_REPLICA_DATABASE,
  },
  adminApiKey: process.env.ADMIN_API_KEY,
  test: {
    baseUrl: process.env.TEST_BASE_URL || 'http://localhost:3000',
    stateId: process.env.TEST_STATE_ID || '24',
    authBaseUrl: process.env.TEST_AUTH_BASE_URL || process.env.AUTH_API_BASE_URL || '',
    authUsername: process.env.TEST_AUTH_USERNAME || '',
    authPassword: process.env.TEST_AUTH_PASSWORD || '',
    accessToken: process.env.TEST_ACCESS_TOKEN || '',
  },
};
