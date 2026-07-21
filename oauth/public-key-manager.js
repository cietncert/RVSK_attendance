const config = require('../config');
const logger = require('../utils/logger');
const redisClient = require('../utils/redis');

const REDIS_KEY = 'auth:public_key';

// Accepts SPKI ("PUBLIC KEY") and PKCS#1 ("RSA PUBLIC KEY") PEM bodies, but the
// BEGIN and END markers MUST match (a mismatched pair is a corrupt key).
const PEM_REGEX = /^(?:-----BEGIN PUBLIC KEY-----[\s\S]+-----END PUBLIC KEY-----|-----BEGIN RSA PUBLIC KEY-----[\s\S]+-----END RSA PUBLIC KEY-----)$/;

let l1Key = null;        // per-process in-memory cache value
let l1ExpiresAt = 0;     // epoch ms when L1 goes stale
let inflightFetch = null;
let nextForcedRefreshAt = 0; // epoch ms before which a forced refresh is throttled

const isValidPem = (body) => typeof body === 'string' && PEM_REGEX.test(body);

function setL1(pem) {
  l1Key = pem;
  l1ExpiresAt = Date.now() + config.auth.localCacheTtlMs;
}

async function fetchKeyFromAuthApi() {
  const url = `${config.auth.baseUrl}${config.auth.publicKeyPath}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), config.auth.keyFetchTimeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Auth API public key endpoint responded with HTTP ${res.status}`);
    }
    const body = (await res.text()).trim();
    if (!isValidPem(body)) {
      throw new Error('Auth API returned an invalid PEM public key');
    }
    return body;
  } finally {
    clearTimeout(timeout);
  }
}

// Reads from the shared Redis cache. Soft-fails to null on any Redis error.
async function readFromRedis() {
  try {
    const pem = await redisClient.get(REDIS_KEY);
    return isValidPem(pem) ? pem : null;
  } catch (error) {
    logger.error('Redis read for auth public key failed (soft):', error);
    return null;
  }
}

// Writes to the shared Redis cache with the 5 min TTL. Soft-fails on error.
async function writeToRedis(pem) {
  try {
    await redisClient.set(REDIS_KEY, pem, { EX: config.auth.redisTtlSeconds });
  } catch (error) {
    logger.error('Redis write for auth public key failed (soft):', error);
  }
}

// Single-flight fetch from origin → populate Redis (5 min) + L1.
function fetchAndCache() {
  if (!inflightFetch) {
    inflightFetch = fetchKeyFromAuthApi()
      .then((pem) => {
        setL1(pem);
        // Populate the shared Redis cache in the BACKGROUND — callers get the key as
        // soon as it is fetched and in L1, and must not block on the Redis write RTT.
        writeToRedis(pem)
          .then(() => logger.info('Auth public key fetched from auth service and cached.'))
          .catch(() => {}); // writeToRedis already soft-fails; extra guard
        return pem;
      })
      .finally(() => {
        inflightFetch = null;
      });
  }
  return inflightFetch;
}

// Forced origin refresh (bypasses L1 and Redis reads). Used at boot and on rotation.
function refreshPublicKey() {
  if (config.auth.staticPublicKey) {
    setL1(config.auth.staticPublicKey.trim());
    return Promise.resolve(l1Key);
  }
  return fetchAndCache();
}

// Read path: static pin → L1 → Redis → origin fetch.
async function getPublicKey() {
  if (config.auth.staticPublicKey) {
    if (!l1Key) setL1(config.auth.staticPublicKey.trim());
    return l1Key;
  }
  if (l1Key && Date.now() < l1ExpiresAt) {
    return l1Key;
  }
  const fromRedis = await readFromRedis();
  if (fromRedis) {
    setL1(fromRedis);
    return fromRedis;
  }
  return fetchAndCache();
}

/**
 * Called when a token signature fails verification — the auth service may have
 * rotated its key pair. Throttled so a flood of garbage tokens cannot be used
 * to hammer the auth API. Returns the fresh key, or null when throttled or the
 * fetch failed. Never rejects.
 */
async function refreshOnVerificationFailure() {
  if (Date.now() < nextForcedRefreshAt) {
    return null;
  }
  // Concurrent callers are collapsed by fetchAndCache()'s single-flight (they share
  // one HTTP request and all receive the fresh key), so we don't reserve the slot
  // up-front. The next-allowed time is set by the OUTCOME:
  //  • key actually ROTATED (fresh key differs) → full window (no need to refetch soon)
  //  • key UNCHANGED (e.g. a malformed/garbage token, not a rotation) → short cooldown,
  //    so it can't block a genuine rotation moments later
  //  • fetch FAILED (transient) → short cooldown, so a real rotation isn't blocked for
  //    the full window
  const previous = l1Key;
  try {
    const pem = await refreshPublicKey();
    const rotated = pem !== previous;
    nextForcedRefreshAt = Date.now()
      + (rotated ? config.auth.forcedRefreshMinIntervalMs : config.auth.forcedRefreshRetryMs);
    return pem;
  } catch (error) {
    logger.error('Forced auth public key refresh failed:', error);
    nextForcedRefreshAt = Date.now() + config.auth.forcedRefreshRetryMs;
    return null;
  }
}

/**
 * Best-effort boot warm of the cache (reuses Redis if another worker already
 * populated it). Never throws and never blocks startup: on failure it retries
 * in the background while authenticateToken fails closed (503) until a key is
 * available. No periodic timer — the 5 min Redis TTL governs refresh cadence, and
 * the next request after expiry lazily repopulates it.
 */
function initialize() {
  getPublicKey()
    .then(() => logger.info('Auth public key warmed at boot.'))
    .catch((error) => {
      logger.error('Initial auth public key warm failed, will fetch lazily:', error);
      setTimeout(initialize, config.auth.keyRetryDelayMs).unref();
    });
}

/** Test hook — clears in-memory state only (not the Redis stub). */
function _resetForTests() {
  l1Key = null;
  l1ExpiresAt = 0;
  inflightFetch = null;
  nextForcedRefreshAt = 0;
}

module.exports = {
  getPublicKey,
  refreshPublicKey,
  refreshOnVerificationFailure,
  initialize,
  _resetForTests,
};
