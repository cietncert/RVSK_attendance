const winston = require('winston');
const expressWinston = require('express-winston');

expressWinston.requestWhitelist.push('body');

const logger = winston.createLogger({
  format: winston.format.simple(),
  transports: [
    new winston.transports.Console({
      level: 'error',
    }),
  ],
});

module.exports = expressWinston.errorLogger({
  winstonInstance: logger,
});
