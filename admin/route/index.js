const { Router } = require('express');
const maintenance = require('../../utils/maintenance');
const adminAuth = require('../middleware/auth');

const router = Router();

const VALID_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']);
const PATTERN_REGEX = /^(GET|POST|PUT|PATCH|DELETE) \/.+/i;

function validateEndpoints(endpoints) {
  if (!Array.isArray(endpoints) || endpoints.length === 0) {
    return 'endpoints must be a non-empty array';
  }
  for (const ep of endpoints) {
    if (typeof ep !== 'string' || !PATTERN_REGEX.test(ep)) {
      return `invalid endpoint format: "${ep}". Expected "METHOD /path" e.g. "POST /api/v2/states/:stateId/schools/student-attendance/bulk"`;
    }
    const method = ep.split(' ')[0].toUpperCase();
    if (!VALID_METHODS.has(method)) {
      return `unsupported HTTP method in: "${ep}"`;
    }
  }
  return null;
}

// GET /api/admin/maintenance — list all endpoints currently in maintenance
router.get('/admin/maintenance', adminAuth, async (req, res) => {
  try {
    const disabledEndpoints = await maintenance.list();
    return res.json({ disabledEndpoints });
  } catch (err) {
    return res.status(500).json({ error: 'server_error' });
  }
});

// POST /api/admin/maintenance — enable or disable endpoints
// Body: { "action": "disable" | "enable", "endpoints": ["POST /api/v2/states/:stateId/schools/student-attendance/bulk"] }
router.post('/admin/maintenance', adminAuth, async (req, res) => {
  const { action, endpoints } = req.body;

  if (!['enable', 'disable'].includes(action)) {
    return res.status(400).json({
      error: 'invalid_request_body',
      details: 'action must be "enable" or "disable"',
    });
  }

  const validationError = validateEndpoints(endpoints);
  if (validationError) {
    return res.status(400).json({ error: 'invalid_request_body', details: validationError });
  }

  try {
    if (action === 'disable') {
      await maintenance.addToMaintenance(endpoints);
    } else {
      await maintenance.removeFromMaintenance(endpoints);
    }
    const disabledEndpoints = await maintenance.list();
    return res.json({ disabledEndpoints });
  } catch (err) {
    return res.status(500).json({ error: 'server_error' });
  }
});

module.exports = router;
