const redisClient = require('./redis');

const REDIS_KEY = 'maintenance:disabled_routes';

function patternToRegex(pattern) {
  const spaceIdx = pattern.indexOf(' ');
  const method = pattern.slice(0, spaceIdx).toUpperCase();
  const path = pattern.slice(spaceIdx + 1);
  const regexStr = path.replace(/:([^/]+)/g, '[^/]+');
  return { method, regex: new RegExp(`^${regexStr}$`) };
}

async function isDisabled(method, path) {
  const patterns = await redisClient.sMembers(REDIS_KEY);
  return patterns.some((pattern) => {
    const { method: pm, regex } = patternToRegex(pattern);
    return pm === method.toUpperCase() && regex.test(path);
  });
}

async function addToMaintenance(patterns) {
  await redisClient.sAdd(REDIS_KEY, patterns.map((p) => p.trim()));
}

async function removeFromMaintenance(patterns) {
  await redisClient.sRem(REDIS_KEY, patterns.map((p) => p.trim()));
}

async function list() {
  return redisClient.sMembers(REDIS_KEY);
}

module.exports = {
  isDisabled, addToMaintenance, removeFromMaintenance, list,
};
