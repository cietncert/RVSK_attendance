/**
 * Middleware to handle JSON syntax errors
 * Returns a clean 400 response for malformed JSON
 */
const jsonErrorHandler = (err, req, res, next) => {
  // Check if error is a JSON syntax error
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      error: 'BAD_REQUEST',
      message: 'Invalid JSON syntax in request body',
    });
  }

  // Pass other errors to next middleware
  return next(err);
};

module.exports = jsonErrorHandler;
