const config = require('./config');
const app = require('./app');
const logger = require('./utils/logger');
const publicKeyManager = require('./oauth/public-key-manager');

// Fetch the central-auth public key at boot and cache it (Redis, 10 min).
// Non-blocking: on failure the middleware fails closed (503) and the
// manager keeps retrying in the background.
publicKeyManager.initialize();

const server = app.listen(config.server.port, () => logger.info(`API running on port ${config.server.port}.`));
server.keepAliveTimeout = 65000;
server.headersTimeout = 66000;
