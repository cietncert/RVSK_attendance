const Sequelize = require('sequelize');
const config = require('../config');

const sequelize = new Sequelize({
  host: config.postgres.host,
  port: config.postgres.port,
  username: config.postgres.user,
  password: config.postgres.password,
  database: config.postgres.database,
  dialect: 'postgres',
  dialectOptions: {
    ssl: {
      require: true, // This will help you. But you will see nwe error
      rejectUnauthorized: false, // This line will fix new error
    },
  },
  pool: {
    max: 50,
    acquire: 5000,
  },
  logging: false,
});

module.exports = sequelize;
