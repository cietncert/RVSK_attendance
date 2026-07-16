const jwt = require('jsonwebtoken');
const logger = require('../../utils/logger');
const publicKeyManager = require('../public-key-manager');

// The central auth service may store state_id as a number (e.g. 5); route
// params are zero-padded strings (e.g. '05'). Normalize before comparing.
const normalizeStateId = (value) => String(value).padStart(2, '0');

const verifyCentralToken = (token, publicKey) => jwt.verify(token, publicKey, {
  algorithms: ['RS256'], // pinned — prevents algorithm-confusion forgeries
  clockTolerance: 5,
});

const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers.authorization;
  const token = authHeader && authHeader.split(' ')[1];
  if (!token) {
    return res.sendStatus(401);
  }

  let publicKey;
  try {
    publicKey = await publicKeyManager.getPublicKey();
  } catch (error) {
    logger.error('Auth public key unavailable:', error);
    return res.status(503).json({ error: 'auth_unavailable' });
  }

  let decoded = null;
  try {
    decoded = verifyCentralToken(token, publicKey);
  } catch (error) {
    // A signature that doesn't verify may mean the auth service rotated its key pair,
    // so attempt a (throttled, single-flight) refresh and retry ONCE with a fresh key.
    // We gate on `error.name` (a stable jsonwebtoken class name), NOT the internal
    // `error.message` string, so a library rephrase can't silently break rotation
    // recovery. TokenExpiredError / NotBeforeError have a different name and are
    // excluded — refetching the key can't fix an expired/not-yet-valid token. Malformed
    // /garbage tokens land here too, but they're bounded: the refresh is throttled and,
    // when it returns the SAME key (no rotation), only a short cooldown is held (see
    // public-key-manager), so they cannot block a genuine rotation.
    if (error.name === 'JsonWebTokenError') {
      const freshKey = await publicKeyManager.refreshOnVerificationFailure();
      if (freshKey && freshKey !== publicKey) {
        try {
          decoded = verifyCentralToken(token, freshKey);
        } catch (retryError) {
          logger.warn('Token still invalid after auth-key refresh:', retryError.message);
          decoded = null;
        }
      }
    }
  }

  if (!decoded) {
    return res.sendStatus(403);
  }

  if (decoded.state_id === undefined || decoded.state_id === null) {
    return res.status(403).json({ error: 'access_denied' });
  }

  const stateId = normalizeStateId(decoded.state_id);
  if (stateId !== req.params.stateId) {
    return res.status(403).json({ error: 'access_denied' });
  }

  // The live central-auth token carries the user id in `user_id`; the spec doc
  // also mentions `sub`. Accept whichever is present so req.user.sub is populated.
  const subject = decoded.sub ?? decoded.user_id;
  if (subject === undefined) {
    logger.warn('Central-auth token has neither a `sub` nor a `user_id` claim; req.user.sub is undefined.');
  }
  req.user = { sub: subject, stateId };
  return next();
};

module.exports = {
  authenticateToken,
};
