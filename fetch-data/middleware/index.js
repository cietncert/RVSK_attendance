const httpStatus = require('http-status');
const redisClient = require('../../utils/redis');
const { RedisStore } = require("rate-limit-redis");
const { rateLimit } = require("express-rate-limit");
const config = require('../../config');
const model = require('../model');

const apiKeyAuth = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader) {
      return res.status(httpStatus.UNAUTHORIZED).json({
        code: 'AUTH_ERROR',
        message: 'API key is required',
      });
    }
    const [scheme, apiKey] = authHeader.split(' ');
    if (scheme.toLowerCase() !== 'bearer') {
      return res.status(httpStatus.UNAUTHORIZED).json({
        code: 'AUTH_ERROR',
        message: 'Invalid authorization scheme. Use Bearer',
      });
    }
    if (apiKey !== config.fetchDataConfig.dataApiKey) {
      return res.status(httpStatus.UNAUTHORIZED).json({
        code: 'AUTH_ERROR',
        message: 'Invalid API key',
      });
    }
    return next();
  } catch (e) {
    return res.status(httpStatus.INTERNAL_SERVER_ERROR).json({
      code: 'SERVER_ERROR',
      message: 'An error occurred while authenticating',
    });
  }
};

function validate(schema) {
  return (req, res, next) => {
    const { error } = schema.validate(req.body);
    if (error) {
      const { details } = error;
      const message = details.map((i) => i.message).join(',');
      return res.status(httpStatus.BAD_REQUEST).json({ code: 1, message });
    }
    return next();
  };
}



const rateLimiter = rateLimit({
  windowMs: config.fetchDataConfig.rateLimitWindow,  
  max:  config.fetchDataConfig.maxRequestCount,               
  message: {
    message: 'Too many requests, please try again later.'
  },
  standardHeaders: true, 
  legacyHeaders: false,  
  store: new RedisStore({
    sendCommand: (...args) => redisClient.sendCommand(args), 
    prefix: 'rate_limit:',  
  }),
  keyGenerator: () => { 
    return 'global' 
  }
});


module.exports = {
  apiKeyAuth,
  validate,
  rateLimiter,
};
