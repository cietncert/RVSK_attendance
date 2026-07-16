const redis = require("redis");
const config = require("../config");
const logger = require("./logger");

const client = redis.createClient({
  url: `rediss://${config.redis.host}:${config.redis.port}`,
  socket: {
    tls: true,
  },
});
client.connect();

client.on("connect", () => {
  logger.info("Connected to Redis.");
});

client.on("error", (error) => {
  logger.error("Redis error:", error);
});

module.exports = client;
