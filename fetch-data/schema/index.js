const Joi = require('joi');
const config = require('../../config');

module.exports = {
  fetch: Joi.object().keys({
    dbName: Joi.string()
      .pattern(/^[a-zA-Z0-9_-]+$/)
      .min(1)
      .max(64)
      .required(),

    sqlQuery: Joi.string()
      .required(),

    limit: Joi.number()
      .integer()
      .strict()
      .min(1)
      .max(config.fetchDataConfig.maxLimit)
      .required(),
  }).required(),

};
