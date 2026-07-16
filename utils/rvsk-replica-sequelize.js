const Sequelize = require('sequelize');
const config = require('../config');

const sequelize = new Sequelize({
  host: config.rvskReplica.host,
  port: config.rvskReplica.port,
  username: config.rvskReplica.user,
  password: config.rvskReplica.password,
  database: config.rvskReplica.database,
  dialect: 'postgres',
  dialectOptions: {
    ssl: {
      require: true, // This will help you. But you will see nwe error
      rejectUnauthorized: false, // This line will fix new error
    },
    statement_timeout: 90000,
  },
  pool: {
    max: 50,
    acquire: 5000,
  },
  logging: false,
});

module.exports = sequelize;
