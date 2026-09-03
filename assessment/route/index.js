const { Router } = require('express');
const JoiBase = require('@hapi/joi');
const JoiDate = require('@hapi/joi-date');

const Joi = JoiBase.extend(JoiDate);
const oauthMiddleware = require('../../oauth/middleware');
const logger = require('../../utils/logger');
const assessmentService = require('../service');

const router = Router();

const SQL_COMMAND_PATTERNS = [
  // SQL commands with table/database names (DROP TABLE, CREATE TABLE, etc.)
  /\b(DROP|CREATE|ALTER|TRUNCATE)\s+(TABLE|DATABASE|SCHEMA|INDEX|VIEW|PROCEDURE|FUNCTION|TRIGGER)\b/i,
  // SELECT/INSERT/UPDATE/DELETE with FROM/INTO/SET/WHERE clauses (SQL command structure)
  // Matches: SELECT * FROM, INSERT INTO, UPDATE table SET, DELETE FROM
  /\b(SELECT\s+[\w\s*,()]+\s+FROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b/i,
  // UNION with SELECT
  /\bUNION\s+(ALL\s+)?SELECT\b/i,
  // EXEC/EXECUTE with parentheses or stored procedures
  /\b(EXEC|EXECUTE)\s*[(\w]/i,
  // SQL Server specific functions (XP_, SP_)
  /\b(XP_|SP_)\w+/i,
  // Boolean-based SQL injection patterns
  /(\bOR\b|\bAND\b)\s+['"]?\d+['"]?\s*=\s*['"]?\d+['"]?/i,
  // Time-based SQL injection (SLEEP, WAITFOR, BENCHMARK)
  /\b(SLEEP|WAITFOR|BENCHMARK)\s*\(/i,
];

const containsSqlInjection = (value) => {
  if (typeof value !== 'string') return false;
  // Use context-aware patterns to detect actual SQL commands
  // This catches SQL command structures (e.g., "DROP TABLE") but allows legitimate text
  return SQL_COMMAND_PATTERNS.some((pattern) => pattern.test(value));
};

const XSS_PATTERNS = [
  // Executable script tags (not just text mentions) - case-insensitive
  /<script[^>]*>.*?<\/script>/i,
  // iframe tags (often used for XSS) - case-insensitive
  /<iframe[^>]*>.*?<\/iframe>/i,
  // javascript: protocol in URLs - case-insensitive
  /javascript:/i,
  // Event handlers (onclick, onerror, onload, etc.) - case-insensitive
  /on\w+\s*=/i,
  // img tags with javascript: or event handlers - case-insensitive
  /<img[^>]*(src|onerror|onload)[^>]*=.*?(javascript:|['"]\s*alert)/i,
  // svg with onload - case-insensitive
  /<svg[^>]*onload/i,
  // body/html tags with onload - case-insensitive
  /<(body|html)[^>]*onload/i,
  // input tags with event handlers - case-insensitive
  /<input[^>]*on\w+/i,
  // form with onSubmit - case-insensitive
  /<form[^>]*onSubmit/i,
  // link tags with javascript: protocol - case-insensitive
  /<link[^>]*href[^>]*=.*?javascript:/i,
];

const containsXss = (value) => {
  if (typeof value !== 'string') return false;
  // Use context-aware patterns to detect actual XSS attack vectors
  // Patterns use 'i' flag (case-insensitive) without 'g' flag to avoid state issues
  return XSS_PATTERNS.some((pattern) => pattern.test(value));
};

const securityValidator = (fieldName) => (value, helper) => {
  if (typeof value !== 'string') {
    return value;
  }

  // Check for SQL injection patterns
  if (containsSqlInjection(value)) {
    return helper.message(`${fieldName} contains potentially malicious SQL injection patterns. Please use only valid characters.`);
  }

  // Check for XSS patterns
  if (containsXss(value)) {
    return helper.message(`${fieldName} contains potentially malicious script patterns. Please use only valid characters.`);
  }

  return value;
};

const validateCalendarDate = (value, helper) => {
  if (typeof value !== 'string') return value;
  const parts = value.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return value;
  const [y, m, d] = parts;
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) {
    return helper.message(`"${value}" is not a valid calendar date`);
  }
  return value;
};

const assessmentRegisterSchema = Joi.object({
  assessment_type: Joi.string().required().max(20),
  assessment_name: Joi.string().required().max(100)
    .custom(securityValidator('assessment_name')),
  academic_year: Joi.string()
    .required()
    .pattern(/^\d{4}-\d{2}$/)
    .custom((value, helper) => {
      const [startYear, endYear] = value.split('-');
      const startYearNum = parseInt(startYear, 10);
      const endYearNum = parseInt(`20${endYear}`, 10);
      if (endYearNum !== startYearNum + 1) {
        return helper.message('Academic year end year must be start year + 1');
      }
      return value;
    })
    .messages({
      'string.pattern.base': 'Academic year must be in format YYYY-YY (e.g., 2024-25)',
    }),
  start_date: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .required()
    .custom(validateCalendarDate)
    .messages({ 'string.pattern.base': 'start_date must be in format YYYY-MM-DD' }),
  end_date: Joi.string()
    .pattern(/^\d{4}-\d{2}-\d{2}$/)
    .required()
    .custom(validateCalendarDate)
    .messages({ 'string.pattern.base': 'end_date must be in format YYYY-MM-DD' }),
  applicable_medium_codes: Joi.array().items(Joi.string().max(20)).min(1).required(),
  percentage_benchmark: Joi.object({
    lo_level: Joi.array().items(Joi.number().min(0).max(100)).min(1).required(),
    subject_level: Joi.array().items(Joi.number().min(0).max(100)).min(1).required(),
  }).optional().custom((value, helper) => {
    if (!value) {
      return value;
    }
    for (let i = 0; i < value.subject_level.length - 1; i += 1) {
      if (value.subject_level[i] <= value.subject_level[i + 1]) {
        return helper.message('percentage_benchmark.subject_level array must be in strictly descending order');
      }
    }
    for (let i = 0; i < value.lo_level.length - 1; i += 1) {
      if (value.lo_level[i] <= value.lo_level[i + 1]) {
        return helper.message('percentage_benchmark.lo_level array must be in strictly descending order');
      }
    }
    return value;
  }),
});

const subjectLevelUploadSchema = Joi.object({
  data: Joi.array().items(Joi.object({
    udise_code: Joi.string().max(20).required(),
    grade: Joi.number().integer().min(-3).max(12)
      .strict()
      .required(),
    gender: Joi.string().valid('M', 'F', 'T').optional().allow(null),
    subject_code: Joi.string().required().max(20),
    medium: Joi.string().required().max(20),
    count_students_assessed: Joi.number().integer().min(0).max(2147483647)
      .required(),
    avg_percent: Joi.number().min(0).max(100).required(),
    count_students_achieving_benchmark: Joi.array().items(Joi.number().integer().min(0)
      .max(2147483647))
      .min(1)
      .optional(),
    count_students_absent: Joi.number().integer().min(0).max(2147483647)
      .required(),
  })).min(1).max(1000)
    .required(),
}).custom((value, helper) => {
  const combinations = new Set();
  // eslint-disable-next-line no-restricted-syntax
  for (let i = 0; i < value.data.length; i += 1) {
    const item = value.data[i];
    if (item.gender === null || item.gender === undefined) {
      item.gender = 'NA';
    }
    const combination = `${item.udise_code}|${item.grade}|${item.gender}|${item.subject_code}|${item.medium}`;
    if (combinations.has(combination)) {
      return helper.message(
        'Only one submission per udise_code, grade, gender, subject_code, and medium combination is allowed. '
        + `Please remove duplicates. Received duplicates for udise_code: ${item.udise_code}, `
        + `grade: ${item.grade}, gender: ${item.gender}, subject_code: ${item.subject_code}, medium: ${item.medium}`,
      );
    }
    combinations.add(combination);
    // Check that count_students_absent + count_students_assessed > 0
    const totalStudents = item.count_students_absent + item.count_students_assessed;
    if (totalStudents <= 0) {
      return helper.message(
        `count_students_absent + count_students_assessed must be greater than 0 for udise_code: ${item.udise_code}, grade: ${item.grade}, gender: ${item.gender}, subject_code: ${item.subject_code}, medium: ${item.medium}`,
      );
    }
    // Check if sum of count_students_achieving_benchmark exceeds count_students_assessed
    if (item.count_students_achieving_benchmark) {
      const sumBenchmarkCount = item.count_students_achieving_benchmark.reduce(
        (sum, count) => sum + count,
        0,
      );
      if (sumBenchmarkCount > item.count_students_assessed) {
        return helper.message(
          `Sum of count_students_achieving_benchmark (${sumBenchmarkCount}) cannot be greater than count_students_assessed (${item.count_students_assessed}) for udise_code: ${item.udise_code}, grade: ${item.grade}, gender: ${item.gender}, subject_code: ${item.subject_code}, medium: ${item.medium}`,
        );
      }
    }
  }
  return value;
});

const loLevelUploadSchema = Joi.object({
  data: Joi.array().items(Joi.object({
    udise_code: Joi.string().max(20).required(),
    grade: Joi.number().integer().min(-3).max(12)
      .strict()
      .required(),
    gender: Joi.string().valid('M', 'F', 'T').optional().allow(null),
    subject_code: Joi.string().required().max(20),
    medium: Joi.string().required().max(20),
    lo_id: Joi.string().optional().max(20)
      .custom(securityValidator('lo_id')),
    lo_description: Joi.string().required().max(1000)
      .custom(securityValidator('lo_description')),
    avg_percent: Joi.number().min(0).max(100).required(),
    count_students_achieving_benchmark: Joi.array().items(Joi.number().integer().min(0)
      .max(2147483647))
      .min(1)
      .optional(),
  })).min(1).max(1000)
    .required(),
}).custom((value, helper) => {
  const combinations = new Set();
  // eslint-disable-next-line no-restricted-syntax
  for (let i = 0; i < value.data.length; i += 1) {
    const item = value.data[i];
    if (item.gender === null || item.gender === undefined) {
      item.gender = 'NA';
    }
    const combination = `${item.udise_code}|${item.grade}|${item.gender}|${item.subject_code}|${item.lo_description}|${item.medium}`;
    if (combinations.has(combination)) {
      return helper.message(
        `Only one submission per udise_code, grade, gender, subject_code, lo_description, and medium combination is allowed in a single request. Please remove duplicates and try again. Received duplicates for udise_code: ${item.udise_code}, grade: ${item.grade}, gender: ${item.gender}, subject_code: ${item.subject_code}, lo_description: ${item.lo_description}, medium: ${item.medium}`,
      );
    }
    combinations.add(combination);
  }
  return value;
});

router.post(
  '/v1/states/:stateId/assessments/register',
  oauthMiddleware.authenticateToken,
  async (req, res) => {
    // stateId is validated by oauthMiddleware.authenticateToken
    const {
      value: assessmentData,
      error: validationError,
    } = assessmentRegisterSchema.validate(req.body);

    if (validationError) {
      const errorMessages = validationError.details.map((detail) => {
        const field = detail.path.join('.');
        if (detail.type === 'any.required' || detail.type === 'any.empty') {
          return `Missing required field: ${field}`;
        }
        return detail.message;
      });
      return res.status(400).json({
        error: 'BAD_REQUEST',
        message: errorMessages.join(', '),
      });
    }

    try {
      // Business logic validations
      const { stateId } = req.params;

      // Validate required params
      if (!stateId) {
        return res.status(400).json({
          error: 'BAD_REQUEST',
          message: 'stateId is required in URL parameters',
        });
      }

      const validationResult = await assessmentService.validateAssessmentRegistration(
        assessmentData,
        stateId,
      );

      if (!validationResult.valid) {
        const statusCode = validationResult.error === 'CONFLICT' ? 409 : 400;
        return res.status(statusCode).json({
          error: validationResult.error,
          message: validationResult.message,
        });
      }

      // Register assessment
      const result = await assessmentService.registerAssessment(assessmentData, stateId);

      return res.status(200).json({
        status: 'Registered',
        assessment_id: result.assessmentId,
        message: result.message,
      });
    } catch (error) {
      logger.error('Error registering assessment:', error);
      return res.status(500).json({
        error: 'SERVER_ERROR',
        message: 'An internal server error occurred while registering assessment',
      });
    }
  },
);

router.post(
  '/v1/states/:stateId/assessments/:assessmentId/upload/subject-level/bulk',
  oauthMiddleware.authenticateToken,
  async (req, res) => {
    const {
      value: uploadData,
      error: validationError,
    } = subjectLevelUploadSchema.validate(req.body);

    if (validationError) {
      const errorMessages = validationError.details.map((detail) => {
        const field = detail.path.join('.');
        if (detail.type === 'any.required' || detail.type === 'any.empty') {
          return `Missing required field: ${field}`;
        }
        return detail.message;
      });
      return res.status(400).json({
        error: 'BAD_REQUEST',
        message: errorMessages.join(', '),
      });
    }

    try {
      const { stateId, assessmentId } = req.params;

      // Validate required params
      if (!stateId || !assessmentId) {
        return res.status(400).json({
          error: 'BAD_REQUEST',
          message: 'stateId and assessmentId are required in URL parameters',
        });
      }

      // Validate and fetch assessment
      const assessmentValidation = await assessmentService.validateAndGetAssessment(
        assessmentId,
        stateId,
        true, // requireActive = true for upload routes
      );

      if (!assessmentValidation.valid) {
        const statusCode = assessmentValidation.error === 'FORBIDDEN' ? 403 : 404;
        return res.status(statusCode).json({
          error: assessmentValidation.error,
          message: assessmentValidation.message,
        });
      }

      const { assessment } = assessmentValidation;

      // Validate UDISE codes begin with state ID
      const isAllValid = uploadData.data.every(
        (item) => item.udise_code.startsWith(stateId),
      );
      if (!isAllValid) {
        return res.status(423).json({
          error: 'invalid_records',
          message: 'UDISE Code should begin with the State ID. Please remove records with invalid UDISE Codes and try again.',
        });
      }

      const validationResult = await assessmentService.validateSubjectLevelUpload(
        uploadData.data,
        assessment,
      );

      if (validationResult.serverError) {
        return res.status(500).json({
          error: validationResult.error,
          message: validationResult.message,
        });
      }

      if (!validationResult.valid) {
        const errorMessages = validationResult.errors.map((err) => `Index ${err.index}: ${err.message}`);
        return res.status(400).json({
          error: 'BAD_REQUEST',
          message: errorMessages.join('; '),
        });
      }

      const result = await assessmentService.processSubjectLevelUpload(uploadData.data, assessment);

      return res.status(200).json({
        status: 'Success',
        message: 'Subject-level assessment data uploaded successfully',
        records_processed: result.recordsProcessed,
        records_failed: 0,
      });
    } catch (error) {
      logger.error('Error uploading subject-level assessment data:', error);
      return res.status(500).json({
        error: 'SERVER_ERROR',
        message: 'An internal server error occurred while uploading assessment data',
      });
    }
  },
);

router.post(
  '/v1/states/:stateId/assessments/:assessmentId/upload/lo-level/bulk',
  oauthMiddleware.authenticateToken,
  async (req, res) => {
    const {
      value: uploadData,
      error: validationError,
    } = loLevelUploadSchema.validate(req.body);

    if (validationError) {
      const errorMessages = validationError.details.map((detail) => {
        const field = detail.path.join('.');
        if (detail.type === 'any.required' || detail.type === 'any.empty') {
          return `Missing required field: ${field}`;
        }
        return detail.message;
      });
      return res.status(400).json({
        error: 'BAD_REQUEST',
        message: errorMessages.join(', '),
      });
    }

    try {
      const { stateId, assessmentId } = req.params;

      // Validate required params
      if (!stateId || !assessmentId) {
        return res.status(400).json({
          error: 'BAD_REQUEST',
          message: 'stateId and assessmentId are required in URL parameters',
        });
      }

      // Validate and fetch assessment
      const assessmentValidation = await assessmentService.validateAndGetAssessment(
        assessmentId,
        stateId,
        true, // requireActive = true for upload routes
      );

      if (!assessmentValidation.valid) {
        const statusCode = assessmentValidation.error === 'FORBIDDEN' ? 403 : 404;
        return res.status(statusCode).json({
          error: assessmentValidation.error,
          message: assessmentValidation.message,
        });
      }

      const { assessment } = assessmentValidation;

      // Validate UDISE codes begin with state ID
      const isAllValid = uploadData.data.every(
        (item) => item.udise_code.startsWith(stateId),
      );
      if (!isAllValid) {
        return res.status(423).json({
          error: 'invalid_records',
          message: 'UDISE Code should begin with the State ID. Please remove records with invalid UDISE Codes and try again.',
        });
      }

      const validationResult = await assessmentService.validateLoLevelUpload(
        uploadData.data,
        assessment,
      );

      if (validationResult.serverError) {
        return res.status(500).json({
          error: validationResult.error,
          message: validationResult.message,
        });
      }

      if (!validationResult.valid) {
        const errorMessages = validationResult.errors.map((err) => `Index ${err.index}: ${err.message}`);
        return res.status(400).json({
          error: 'BAD_REQUEST',
          message: errorMessages.join('; '),
        });
      }

      const result = await assessmentService.processLoLevelUpload(uploadData.data, assessment);

      return res.status(200).json({
        status: 'Success',
        message: 'LO-level assessment data uploaded successfully',
        records_processed: result.recordsProcessed,
        records_failed: 0,
      });
    } catch (error) {
      logger.error('Error uploading LO-level assessment data:', error);
      return res.status(500).json({
        error: 'SERVER_ERROR',
        message: 'An internal server error occurred while uploading assessment data',
      });
    }
  },
);

router.patch(
  '/v1/states/:stateId/assessments/:assessmentId/status',
  oauthMiddleware.authenticateToken,
  async (req, res) => {
    // Check if request body is provided (should not be)
    if (req.body && Object.keys(req.body).length > 0) {
      return res.status(400).json({
        error: 'BAD_REQUEST',
        message: 'Request body is not allowed for this endpoint',
      });
    }

    try {
      const { stateId, assessmentId } = req.params;

      // Validate required params
      if (!stateId || !assessmentId) {
        return res.status(400).json({
          error: 'BAD_REQUEST',
          message: 'stateId and assessmentId are required in URL parameters',
        });
      }

      // Validate assessment exists (doesn't need to be active for status route)
      const assessmentValidation = await assessmentService.validateAndGetAssessment(
        assessmentId,
        stateId,
        false, // requireActive = false for status route
      );

      if (!assessmentValidation.valid) {
        const statusCode = assessmentValidation.error === 'FORBIDDEN' ? 403 : 404;
        return res.status(statusCode).json({
          error: assessmentValidation.error,
          message: assessmentValidation.message,
        });
      }

      const result = await assessmentService.closeAssessmentSession(assessmentId);

      if (!result.success) {
        const statusCode = result.error === 'NOT_FOUND' ? 404 : 400;
        return res.status(statusCode).json({
          error: result.error,
          message: result.message,
        });
      }

      return res.status(200).json({
        status: 'Completed',
        message: result.message,
      });
    } catch (error) {
      logger.error('Error closing assessment session:', error);
      return res.status(500).json({
        error: 'SERVER_ERROR',
        message: 'An internal server error occurred while closing assessment session',
      });
    }
  },
);

module.exports = router;
