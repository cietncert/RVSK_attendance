const config = require('../../config');
const rvskReplicaSequelize = require('../../utils/rvsk-replica-sequelize');

const validDBs = {
  rvsk: {
    sequelize: rvskReplicaSequelize,
    encryptionKey: config.fetchDataConfig.rvskEncryptionKey,
  },
};

const errorStatusCodeMapping = {
  invalid_db_name: 1000,
  decryption_error: 1001,
  sql_execution_error: 1002,
  sql_empty_response_error: 1003,
};

module.exports = {
  validDBs,
  errorStatusCodeMapping,
};
