const CryptoJS = require('crypto-js');
const logger = require('../../utils/logger');

const getData = async (sequelize, query, secretKey) => {
  try {
    let result = await sequelize.query(query, {
      type: sequelize.QueryTypes.SELECT,
      raw: true,
      timeout: 1000 * 90,
    });
    if (!result || !result.length) return { error: 'sql_empty_response_error', result: [] };
    result = encodeURIComponent(
      CryptoJS.AES.encrypt(JSON.stringify(result), secretKey).toString(),
    );
    return { error: null, result };
  } catch (err) {
    logger.error('Error in getData function.', err);
    return { error: 'sql_execution_error', result: [] };
  }
};

module.exports = {
  getData,
};
