const config = require('../../config');

module.exports = (req, res, next) => {
  const key = req.headers['x-admin-key'];
  if (!key || key !== config.adminApiKey) {
    return res.status(401).json({ error: 'unauthorized' });
  }
  return next();
};
