const test = require('node:test');
const assert = require('node:assert');
const { generateKeyPair, stubRedis } = require('./helpers');

const pinned = generateKeyPair();
process.env.AUTH_API_BASE_URL = 'http://auth.test';
process.env.AUTH_PUBLIC_KEY_PEM = pinned.publicKey.replace(/\n/g, '\\n');

const redisState = stubRedis();          // avoid a live Redis connection attempt
const publicKeyManager = require('../public-key-manager');

test('uses the pinned key from AUTH_PUBLIC_KEY_PEM — never fetches, never touches Redis', async () => {
  global.fetch = async () => { throw new Error('fetch must not be called'); };
  const pem = await publicKeyManager.getPublicKey();
  assert.strictEqual(pem, pinned.publicKey);
  assert.strictEqual(redisState.gets, 0);
  assert.strictEqual(redisState.sets, 0);
});
