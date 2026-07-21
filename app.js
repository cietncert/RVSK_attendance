const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const compression = require('compression');
const httpStatus = require('http-status');
const bodyParser = require('body-parser');
const jsonErrorHandler = require('./middleware/json-error-handler');
const errorLogger = require('./middleware/error-logger');
const routes = require('./route');
const maintenance = require('./utils/maintenance');

const app = express();
app.use(cors());
app.use(compression());
app.use(helmet.strictTransportSecurity());
app.use(helmet.xContentTypeOptions());
app.use(bodyParser.json({ limit: '1.5mb' }));
app.use(bodyParser.urlencoded({ extended: true }));
app.use(jsonErrorHandler);
app.use('/api/ping', (req, res) => res.sendStatus(httpStatus.OK));
app.use('/api/version', (req, res) => res.status(200).json({ version: 'v1.0.0' }));
app.use(async (req, res, next) => {
  try {
    if (!req.path.startsWith('/api/admin') && await maintenance.isDisabled(req.method, req.path)) {
      return res.status(503).json({ error: 'service_unavailable', message: 'This endpoint is currently under maintenance.' });
    }
  } catch (err) {
    // Redis failure — fail open so other routes remain accessible
  }
  return next();
});
app.use(routes);
app.use(errorLogger);

module.exports = app;
