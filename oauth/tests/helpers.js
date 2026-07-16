const crypto = require('crypto');
const jwt = require('jsonwebtoken');

// RSA keypair in the same shape the central auth service publishes (SPKI PEM).
const generateKeyPair = () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  return { publicKey: publicKey.trim(), privateKey };
};

// Mints an RS256 token with the central auth claim shape: { sub, state_id, iat, exp }.
const signToken = (privateKey, claims = {}, options = {}) => jwt.sign(
  { sub: 'user-uuid-1', state_id: '24', ...claims },
  privateKey,
  { algorithm: 'RS256', expiresIn: '1h', ...options },
);

// Hand-rolled HS256 token (bypasses jsonwebtoken's sign-side key checks) —
// used to prove the middleware rejects algorithm-confusion forgeries.
const forgeHs256Token = (payload, secret) => {
  const b64 = (obj) => Buffer.from(JSON.stringify(obj)).toString('base64url');
  const header = b64({ alg: 'HS256', typ: 'JWT' });
  const body = b64({ exp: Math.floor(Date.now() / 1000) + 3600, ...payload });
  const signature = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${signature}`;
};

// Replaces global.fetch with a controllable stub for the auth API.
// Mutate the returned state object to simulate rotation (`state.pem = ...`)
// or outage (`state.fail = true`); `state.calls` counts fetches.
const stubFetch = (initialPem) => {
  const state = { pem: initialPem, calls: 0, fail: false };
  global.fetch = async () => {
    state.calls += 1;
    if (state.fail) throw new Error('ECONNREFUSED (stubbed)');
    return { ok: true, status: 200, text: async () => state.pem };
  };
  return state;
};

// Injects an in-memory Redis double into require.cache for utils/redis.
// Includes both the auth-key methods (get/set) and the maintenance / rate-limit
// methods (sMembers/sAdd/sRem/sendCommand) so the same stub serves the whole app.
// Mutate `state.fail = true` to simulate a Redis outage; inspect
// `state.gets`, `state.sets`, `state.lastSet`, and `state.store`.
const stubRedis = () => {
  const state = {
    store: new Map(), gets: 0, sets: 0, fail: false, lastSet: null,
  };
  const redisStub = {
    get: async (key) => {
      state.gets += 1;
      if (state.fail) throw new Error('redis down (stubbed)');
      return state.store.has(key) ? state.store.get(key) : null;
    },
    set: async (key, value, opts) => {
      state.sets += 1;
      state.lastSet = { key, value, opts };
      if (state.fail) throw new Error('redis down (stubbed)');
      state.store.set(key, value);
      return 'OK';
    },
    sMembers: async () => [],
    sAdd: async () => 0,
    sRem: async () => 0,
    // fetch-data/middleware's RedisStore (rate-limit-redis) calls
    // sendCommand(['SCRIPT', 'LOAD', <lua>]) at construction time — merely
    // requiring app.js triggers this — and throws if the reply isn't a
    // string SHA. Fake a plausible SHA so that unawaited construction-time
    // call resolves instead of becoming an unhandled rejection.
    sendCommand: async (args) => {
      const [cmd, sub, script] = Array.isArray(args) ? args : [];
      if (cmd === 'SCRIPT' && sub === 'LOAD') {
        return crypto.createHash('sha1').update(script).digest('hex');
      }
      return 0;
    },
    on: () => {},
  };
  const redisPath = require.resolve('../../utils/redis');
  require.cache[redisPath] = {
    id: redisPath, filename: redisPath, loaded: true, exports: redisStub,
  };
  return state;
};

// Minimal Express-response double.
const makeRes = () => {
  const res = { statusCode: null, body: null };
  res.status = (code) => { res.statusCode = code; return res; };
  res.json = (payload) => { res.body = payload; return res; };
  res.sendStatus = (code) => { res.statusCode = code; return res; };
  return res;
};

module.exports = {
  generateKeyPair, signToken, forgeHs256Token, stubFetch, stubRedis, makeRes,
};
