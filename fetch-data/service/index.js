const CryptoJS = require('crypto-js');
const model = require('../model');
const { validDBs, errorStatusCodeMapping } = require('../constant');
const logger = require('../../utils/logger');

const decryptQuery = async (sqlQuery, secretKey) => {
  try {
    const decodedQuery = decodeURIComponent(sqlQuery);
    const bytes = CryptoJS.AES.decrypt(decodedQuery, secretKey);
    const decrypted = bytes.toString(CryptoJS.enc.Utf8);
    if (!decrypted) {
      return { valid: false, query: '' };
    }
    let query = JSON.parse(decrypted);
    query = query.trim();
    if(query[query.length-1]===';')query = query.slice(0,query.length-1);
    return { valid: true, query };
  } catch (err) {
    logger.error('Error in decryptQuery Function', err);
    return { valid: false, query: '' };
  }
};

const fetchData = async (dbName, sqlQuery, limit) => {
  try {
    if (!validDBs.hasOwnProperty(dbName)) {
      return {
        statusCode: errorStatusCodeMapping.invalid_db_name,
        errorType: 'invalid_db_name',
      };
    }
    const secretKey = validDBs[dbName].encryptionKey;
    let { valid, query } = await decryptQuery(sqlQuery, secretKey);
    if (!valid) {
      return {
        statusCode: errorStatusCodeMapping.decryption_error,
        errorType: 'decryption_error',
      };
    }
    query = `select * from (${query}) as result limit ${limit}`;
    const { error, result } = await model.getData(
      validDBs[dbName].sequelize,
      query,
      secretKey,
    );
    return {
      statusCode: error ? errorStatusCodeMapping[error] : 200,
      errorType: error,
      result,
    };
  } catch (err) {
    logger.error('Error in fetch Data. ', err);
    throw err;
  }
};

module.exports = {
  fetchData,
};
