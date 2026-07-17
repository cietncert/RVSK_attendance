const redis = require('redis');
const config = require('../config');
const logger = require('./logger');

const useTls = config.redis.tls;
const client = redis.createClient({
  url: `${useTls ? 'rediss' : 'redis'}://${config.redis.host}:${config.redis.port}`,
  socket: useTls
    ? {
        tls: useTls,
      }
    : {},
});
client.connect();

client.on('connect', () => {
  logger.info('Connected to Redis.');
});

client.on('error', (error) => {
  logger.error('Redis error:', error);
});

module.exports = client;
