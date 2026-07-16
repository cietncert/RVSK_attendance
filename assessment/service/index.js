// const crypto = require('crypto');
const { Op, QueryTypes } = require('sequelize');
const {
  AssessmentTypeMaster,
  AssessmentSession,
  MediumMaster,
  SubjectMaster,
  AssessmentSubjectData,
  AssessmentLoData,
  AssessmentSubjectDataHistory,
  AssessmentLoDataHistory,
  StateAcademicYearMaster,
} = require('../model');
const { School } = require('../../school/model');
const sequelize = require('../../utils/sequelize');
const logger = require('../../utils/logger');
const config = require('../../config');

const MAX_PAST_ACADEMIC_YEARS = config.maxPastAcademicYears;

/**
 * Validates if assessment type exists in master table and returns assessment config
 */
const validateAssessmentType = async (assessmentType) => {
  try {
    const assessment = await AssessmentTypeMaster.findOne({
      where: {
        assessmentType,
        isActive: true,
      },
      raw: true, // MEMORY FIX: Return plain object instead of Sequelize instance
    });
    return assessment;
  } catch (error) {
    logger.error('Error validating assessment type:', error);
    throw error;
  }
};

/**
 * Validates academic year format (YYYY-YY)
 */
/**
 * Gets academic year dates from master table for a given state and academic year
 */
const getAcademicYearDates = async (stateId, academicYear) => {
  try {
    const stateConfig = await StateAcademicYearMaster.findOne({
      where: { stateId, academicYear },
      raw: true, // MEMORY FIX: Return plain object instead of Sequelize instance
    });

    if (!stateConfig) {
      return {
        valid: false,
        message: `Academic year configuration not found for stateId: ${stateId} and academicYear: ${academicYear}`,
      };
    }

    const academicYearStart = new Date(stateConfig.startDate);
    academicYearStart.setHours(0, 0, 0, 0);

    const academicYearEnd = new Date(stateConfig.endDate);
    academicYearEnd.setHours(23, 59, 59, 999);

    return {
      valid: true,
      academicYearStart,
      academicYearEnd,
    };
  } catch (error) {
    logger.error('Error getting academic year dates:', error);
    throw error;
  }
};

/**
 * Validates academic year exists in master table
 * and is not more than MAX_PAST_ACADEMIC_YEARS in past
 */
const validateAcademicYearRange = async (academicYear, stateId) => {
  // Check if academic year exists in master table for this state
  const academicYearConfig = await StateAcademicYearMaster.findOne({
    where: { stateId, academicYear },
    raw: true, // MEMORY FIX: Return plain object instead of Sequelize instance
  });

  if (!academicYearConfig) {
    return {
      valid: false,
      message: `Academic year ${academicYear} not found in master table for stateId: ${stateId}`,
    };
  }

  // Check if today's date lies within the requested academic year's date range
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const todayString = today.toISOString().split('T')[0];
  const isCurrentYear = todayString >= academicYearConfig.startDate
    && todayString <= academicYearConfig.endDate;

  // If it's the current academic year, no need to check past limit
  if (isCurrentYear) {
    return { valid: true, isCurrentYear: true };
  }

  // For past academic years, find current academic year and check if too far in past
  const currentAcademicYearConfig = await StateAcademicYearMaster.findOne({
    where: {
      stateId,
      startDate: { [Op.lte]: todayString },
      endDate: { [Op.gte]: todayString },
    },
    raw: true, // MEMORY FIX: Return plain object instead of Sequelize instance
  });

  // If no current academic year found, it means data is missing from the table
  if (!currentAcademicYearConfig) {
    return {
      valid: false,
      error: 'BAD_REQUEST',
      message: `No current academic year found for stateId: ${stateId}. Please ensure the current academic year is configured in the master table.`,
    };
  }

  const [requestedStartYear] = academicYear.split('-');
  const [currentStartYear] = currentAcademicYearConfig.academicYear.split('-');
  const yearsDiff = parseInt(currentStartYear, 10) - parseInt(requestedStartYear, 10);

  if (yearsDiff > MAX_PAST_ACADEMIC_YEARS) {
    return {
      valid: false,
      message: `Academic year cannot be more than ${MAX_PAST_ACADEMIC_YEARS} years in past`,
    };
  }

  return { valid: true, isCurrentYear: false };
};

/**
 * Validates date constraints based on academic year
 */
const validateDates = async (startDate, endDate, academicYear, isCurrentYear, stateId) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = new Date(startDate);
  const end = new Date(endDate);

  // Basic validation: end date should be after start date
  if (end < start) {
    return { valid: false, message: 'End date must be after start date' };
  }

  // Get academic year dates from master table
  const academicYearDates = await getAcademicYearDates(stateId, academicYear);
  if (!academicYearDates.valid) {
    return academicYearDates;
  }

  const { academicYearStart, academicYearEnd } = academicYearDates;

  // Format dates for error message
  const formatDate = (date) => {
    const d = new Date(date);
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
  };

  // Check if start date falls within academic year
  if (start < academicYearStart || start > academicYearEnd) {
    return {
      valid: false,
      message: `Start date must fall within the academic year ${academicYear} (${formatDate(academicYearStart)} to ${formatDate(academicYearEnd)})`,
    };
  }

  // Check if end date falls within academic year
  if (end < academicYearStart || end > academicYearEnd) {
    return {
      valid: false,
      message: `End date must fall within the academic year ${academicYear} (${formatDate(academicYearStart)} to ${formatDate(academicYearEnd)})`,
    };
  }

  // Start date cannot be in future
  if (start > today) {
    return { valid: false, message: 'Start date cannot be in future' };
  }

  return { valid: true };
};

/**
 * Checks if there's an active session for the same assessment type and stateId
 * (irrespective of academic year)
 * Returns session details (assessmentId, academicYear) if found, null otherwise
 */
const checkActiveSession = async (assessmentType, stateId) => {
  try {
    const activeSession = await AssessmentSession.findOne({
      where: {
        assessmentType,
        status: 'in_progress',
        stateId,
      },
      attributes: ['assessmentId', 'academicYear'],
      raw: true, // MEMORY FIX: Return plain object instead of Sequelize instance
    });
    if (!activeSession) {
      return null;
    }
    return {
      assessmentId: activeSession.assessmentId,
      academicYear: activeSession.academicYear,
    };
  } catch (error) {
    logger.error('Error checking active session:', error);
    throw error;
  }
};

/**
 * Checks if dates intersect with any closed session for the same state
 */
const checkDateIntersection = async (assessmentType, academicYear, startDate, endDate, stateId) => {
  try {
    const closedSessions = await AssessmentSession.findAll({
      where: {
        assessmentType,
        academicYear,
        status: 'closed',
        stateId,
      },
      raw: true, // MEMORY FIX: Return plain objects instead of Sequelize instances
    });

    if (!closedSessions || closedSessions.length === 0) {
      return false;
    }

    const newStartDate = new Date(startDate);
    const newEndDate = new Date(endDate);

    const hasIntersection = closedSessions.some((session) => {
      const existingStart = new Date(session.startDate);
      const existingEnd = new Date(session.endDate);
      return newStartDate <= existingEnd && existingStart <= newEndDate;
    });

    return hasIntersection;
  } catch (error) {
    logger.error('Error checking date intersection:', error);
    throw error;
  }
};

/**
 * Generates assessment ID as a unique identifier based on assessment details
 */
const generateAssessmentId = (assessmentType, academicYear) => {
  // Create a unique identifier using hash of combination
  const combination = `${assessmentType}_${academicYear}_${Date.now()}`;
  // const hash = crypto.createHash('sha256').update(combination).digest('hex');
  // // Use first 32 characters of hash for shorter ID
  // return hash.substring(0, 32);
  return combination;
};

/**
 * Generates success message
 */
const generateSuccessMessage = (assessmentType, academicYear, assessmentName) => {
  const yearPart = academicYear.replace('-', '_');
  const typeUpper = assessmentType.toUpperCase();
  return `Upload session registered successfully for ${typeUpper}_${yearPart}_${assessmentName}`;
};

/**
 * Validates if medium codes exist in master table
 */
const validateMediumCodes = async (mediumCodes) => {
  try {
    if (!mediumCodes || mediumCodes.length === 0) {
      return {
        valid: false,
        message: 'applicable_medium_codes is required and must contain at least one code',
      };
    }

    // Check if all medium codes exist in master table
    const validMediums = await MediumMaster.findAll({
      where: {
        mediumCode: { [Op.in]: mediumCodes },
        isActive: true,
      },
      attributes: ['mediumCode'],
      raw: true, // MEMORY FIX: Return plain objects instead of Sequelize instances
    });

    const validCodes = validMediums.map((m) => m.mediumCode);
    const invalidCodes = mediumCodes.filter((code) => !validCodes.includes(code));

    if (invalidCodes.length > 0) {
      return {
        valid: false,
        message: `Invalid medium codes: ${invalidCodes.join(', ')}. These codes do not exist in the master table.`,
      };
    }

    return { valid: true };
  } catch (error) {
    logger.error('Error validating medium codes:', error);
    throw error;
  }
};

/**
 * Main validation function for assessment registration
 */
const validateAssessmentRegistration = async (assessmentData, stateId) => {
  const {
    assessment_type: assessmentType,
    academic_year: academicYear,
    start_date: startDate,
    end_date: endDate,
    applicable_medium_codes: applicableMediumCodes,
  } = assessmentData;

  // 1. Validate assessment type exists and get config
  const assessmentTypeConfig = await validateAssessmentType(assessmentType);
  if (!assessmentTypeConfig) {
    return {
      valid: false,
      error: 'BAD_REQUEST',
      message: `Invalid assessment_type: ${assessmentType}.Assessment type doesn't exist in master data.`,
    };
  }

  // 2. Validate percentage_benchmark based on isBenchmarkAllowed
  if (assessmentTypeConfig.isBenchmarkAllowed) {
    if (!assessmentData.percentage_benchmark) {
      return {
        valid: false,
        error: 'BAD_REQUEST',
        message: `percentage_benchmark is required for assessment_type: ${assessmentType}`,
      };
    }
  } else if (assessmentData.percentage_benchmark) {
    return {
      valid: false,
      error: 'BAD_REQUEST',
      message: `percentage_benchmark is not allowed for assessment_type: ${assessmentType}`,
    };
  }

  // 3. Validate applicable medium codes
  const mediumCodesValidation = await validateMediumCodes(applicableMediumCodes);
  if (!mediumCodesValidation.valid) {
    return {
      valid: false,
      error: 'BAD_REQUEST',
      message: mediumCodesValidation.message,
    };
  }

  // 4. Validate academic year range
  const rangeValidation = await validateAcademicYearRange(academicYear, stateId);
  if (!rangeValidation.valid) {
    return {
      valid: false,
      error: 'BAD_REQUEST',
      message: rangeValidation.message,
    };
  }

  const { isCurrentYear } = rangeValidation;

  // 5. Validate dates
  const dateValidation = await validateDates(
    startDate,
    endDate,
    academicYear,
    isCurrentYear,
    stateId,
  );
  if (!dateValidation.valid) {
    return {
      valid: false,
      error: 'BAD_REQUEST',
      message: dateValidation.message,
    };
  }

  // 6. Check for active session (irrespective of academic year)
  //    for same assessment type and stateId
  const activeSession = await checkActiveSession(assessmentType, stateId);
  if (activeSession) {
    return {
      valid: false,
      error: 'CONFLICT',
      message: `An active session already exists for assessment_type: ${assessmentType} and stateId: ${stateId}. Active session details - Assessment ID: ${activeSession.assessmentId}, Academic Year: ${activeSession.academicYear}. Please close the existing session before registering a new one.`,
    };
  }

  // 7. Check for date intersection with closed sessions for same state
  const hasIntersection = await checkDateIntersection(
    assessmentType,
    academicYear,
    startDate,
    endDate,
    stateId,
  );
  if (hasIntersection) {
    return {
      valid: false,
      error: 'CONFLICT',
      message: `Date range intersects with an existing closed session for assessment_type: ${assessmentType}, academic_year: ${academicYear}, and stateId: ${stateId}.`,
    };
  }

  return { valid: true };
};

/**
 * Registers a new assessment session
 */
const registerAssessment = async (assessmentData, stateId) => {
  try {
    const assessmentId = generateAssessmentId(
      assessmentData.assessment_type,
      assessmentData.academic_year,
    );

    const session = await AssessmentSession.create({
      assessmentId,
      assessmentType: assessmentData.assessment_type,
      assessmentName: assessmentData.assessment_name,
      academicYear: assessmentData.academic_year,
      startDate: assessmentData.start_date,
      endDate: assessmentData.end_date,
      percentageBenchmark: assessmentData.percentage_benchmark,
      applicableMediumCodes: assessmentData.applicable_medium_codes,
      status: 'in_progress',
      stateId,
    });

    return {
      assessmentId: session.assessmentId,
      message: generateSuccessMessage(
        assessmentData.assessment_type,
        assessmentData.academic_year,
        assessmentData.assessment_name,
      ),
    };
  } catch (error) {
    logger.error('Error registering assessment:', error);
    throw error;
  }
};

/**
 * Validates subject-level upload data
 */
const validateSubjectLevelUpload = async (data, assessment) => {
  const errors = [];

  const { percentageBenchmark, assessmentType, applicableMediumCodes } = assessment;

  // Get assessment type config to check if benchmark is allowed
  const assessmentTypeConfig = await AssessmentTypeMaster.findOne({
    where: {
      assessmentType,
      isActive: true,
    },
    attributes: ['isBenchmarkAllowed', 'allowedGrades'],
  });

  if (!assessmentTypeConfig) {
    return {
      valid: false,
      serverError: true,
      error: 'CONFIGURATION_ERROR',
      message: 'An error occurred while validating subject-level data. The assessment type configuration is missing or has been deactivated.',
    };
  }

  const isBenchmarkAllowed = assessmentTypeConfig.isBenchmarkAllowed;
  const allowedGrades = assessmentTypeConfig.allowedGrades;
  const expectedBenchmarkCount = percentageBenchmark?.subject_level?.length || 0;

  if (!allowedGrades || !Array.isArray(allowedGrades) || allowedGrades.length === 0) {
    return {
      valid: false,
      serverError: true,
      error: 'CONFIGURATION_ERROR',
      message: 'An error occurred while validating subject-level data. Allowed grades are not configured for this assessment type.',
    };
  }

  if (!applicableMediumCodes || !Array.isArray(applicableMediumCodes) || applicableMediumCodes.length === 0) {
    return {
      valid: false,
      serverError: true,
      error: 'CONFIGURATION_ERROR',
      message: 'An error occurred while validating subject-level data. Applicable medium codes are not configured for this assessment.',
    };
  }

  const udiseSet = new Set();
  const subjectSet = new Set();
  for (const item of data) {
    udiseSet.add(item.udise_code);
    subjectSet.add(item.subject_code);
  }
  const uniqueUdiseCodes = [...udiseSet];
  const uniqueSubjectCodes = [...subjectSet];

  const validSchools = await School.findAll({
    where: { udiseCode: { [Op.in]: uniqueUdiseCodes } },
    attributes: ['udiseCode'],
    raw: true,
  });
  const validSchoolSet = new Set(validSchools.map(s => s.udiseCode));
  uniqueUdiseCodes.length = 0;

  const validSubjects = await SubjectMaster.findAll({
    where: {
      subjectCode: { [Op.in]: uniqueSubjectCodes },
      isActive: true,
    },
    attributes: ['subjectCode'],
    raw: true,
  });
  const validSubjectSet = new Set(validSubjects.map(s => s.subjectCode));
  uniqueSubjectCodes.length = 0;

  data.forEach((item, i) => {
    // Validate grade based on allowed grades
    if (!allowedGrades.includes(item.grade)) {
      errors.push({
        index: i,
        message: `For ${assessmentType} assessment type, grade must be one of: ${allowedGrades.join(', ')}. Received: ${item.grade}`,
      });
    }

    // Validate school UDISE code exists
    if (!validSchoolSet.has(item.udise_code)) {
      errors.push({
        index: i,
        message: `School UDISE code does not exist: ${item.udise_code}`,
      });
    }

    // Validate subject code exists
    if (!validSubjectSet.has(item.subject_code)) {
      errors.push({
        index: i,
        message: `Subject code does not exist: ${item.subject_code}`,
      });
    }

    // Validate medium code is in applicable medium codes
    if (!applicableMediumCodes.includes(item.medium)) {
      errors.push({
        index: i,
        message: `Medium '${item.medium}' is not in the applicable medium codes for this assessment. Applicable medium codes: ${applicableMediumCodes.join(', ')}`,
      });
    }

    // Validate benchmark data only if benchmark is allowed
    if (isBenchmarkAllowed) {
      if (!item.count_students_achieving_benchmark) {
        errors.push({
          index: i,
          message: 'count_students_achieving_benchmark is required for this assessment type',
        });
      } else {
        // Validate benchmark count array length matches
        const actualBenchmarkCount = item.count_students_achieving_benchmark.length;
        if (actualBenchmarkCount !== expectedBenchmarkCount) {
          errors.push({
            index: i,
            message: `count_students_achieving_benchmark array length (${actualBenchmarkCount}) does not match expected length (${expectedBenchmarkCount}) from assessment percentage_benchmark.subject_level`,
          });
        }
      }
    } else if (item.count_students_achieving_benchmark) {
      // If benchmark is not allowed but provided, return error
      errors.push({
        index: i,
        message: 'count_students_achieving_benchmark is not allowed for this assessment type',
      });
    }
  });

  validSchoolSet.clear();
  validSubjectSet.clear();

  return {
    valid: errors.length === 0,
    errors,
  };
};

/**
 * Processes and stores subject-level assessment data
 */
const processSubjectLevelUpload = async (data, assessment) => {
  try {
    const { assessmentId, assessmentType } = assessment;

    const dbRecords = data.map((item) => {
      const record = {
        assessmentId,
        schoolUdiseCode: item.udise_code,
        grade: item.grade,
        gender: item.gender,
        subjectCode: item.subject_code,
        medium: item.medium,
        assessmentType,
        countStudentsAssessedSubject: item.count_students_assessed,
        avgPercent: item.avg_percent,
        countAbsentStudents: item.count_students_absent,
        studentAchievingBenchmarkCount: item.count_students_achieving_benchmark,
      };

      return record;
    });

    await AssessmentSubjectData.bulkCreate(dbRecords, {
      updateOnDuplicate: [
        'countStudentsAssessedSubject',
        'avgPercent',
        'studentAchievingBenchmarkCount',
        'countAbsentStudents',
        'medium',
        'updatedAt',
      ],
      conflictFields: [
        'schoolUdiseCode',
        'grade',
        'gender',
        'subjectCode',
        'medium',
        'assessmentId',
      ],
    });

    await AssessmentSubjectDataHistory.bulkCreate(dbRecords);

    return { success: true, recordsProcessed: data.length };
  } catch (error) {
    logger.error('Error processing subject-level upload:', error);
    throw error;
  }
};

/**
 * Validates LO-level upload data
 */
const validateLoLevelUpload = async (data, assessment) => {
  const errors = [];

  const {
    percentageBenchmark,
    assessmentType,
    assessmentId,
    applicableMediumCodes,
  } = assessment;

  // Get assessment type config to check if benchmark is allowed
  const assessmentTypeConfig = await AssessmentTypeMaster.findOne({
    where: {
      assessmentType,
      isActive: true,
    },
    attributes: ['isBenchmarkAllowed', 'allowedGrades'],
  });

  if (!assessmentTypeConfig) {
    return {
      valid: false,
      serverError: true,
      error: 'CONFIGURATION_ERROR',
      message: 'An error occurred while validating LO-level data. The assessment type configuration is missing or has been deactivated.',
    };
  }

  const isBenchmarkAllowed = assessmentTypeConfig.isBenchmarkAllowed;
  const allowedGrades = assessmentTypeConfig.allowedGrades;
  const expectedBenchmarkCount = percentageBenchmark?.lo_level?.length || 0;

  if (!allowedGrades || !Array.isArray(allowedGrades) || allowedGrades.length === 0) {
    return {
      valid: false,
      serverError: true,
      error: 'CONFIGURATION_ERROR',
      message: 'An error occurred while validating LO-level data. Allowed grades are not configured for this assessment type.',
    };
  }

  if (!applicableMediumCodes || !Array.isArray(applicableMediumCodes) || applicableMediumCodes.length === 0) {
    return {
      valid: false,
      serverError: true,
      error: 'CONFIGURATION_ERROR',
      message: 'An error occurred while validating LO-level data. Applicable medium codes are not configured for this assessment.',
    };
  }

  // Build unique (school_udise_code, grade, gender, subject_code, medium) and unique udise/subject in one pass
  const seen = new Set();
  const udiseSet = new Set();
  const subjectSet = new Set();
  const udiseArr = [];
  const gradeArr = [];
  const genderArr = [];
  const subjectArr = [];
  const mediumArr = [];
  for (const item of data) {
    udiseSet.add(item.udise_code);
    subjectSet.add(item.subject_code);
    const key = `${item.udise_code}|${item.grade}|${item.gender}|${item.subject_code}|${item.medium}`;
    if (seen.has(key)) continue;
    seen.add(key);
    udiseArr.push(item.udise_code);
    gradeArr.push(item.grade);
    genderArr.push(item.gender);
    subjectArr.push(item.subject_code);
    mediumArr.push(item.medium);
  }
  seen.clear();
  const uniqueUdiseCodes = [...udiseSet];
  const uniqueSubjectCodes = [...subjectSet];
  udiseSet.clear();
  subjectSet.clear();

  const validSchools = await School.findAll({
    where: { udiseCode: { [Op.in]: uniqueUdiseCodes } },
    attributes: ['udiseCode'],
    raw: true,
  });
  const validSchoolSet = new Set(validSchools.map(s => s.udiseCode));
  uniqueUdiseCodes.length = 0;

  const validSubjects = await SubjectMaster.findAll({
    where: {
      subjectCode: { [Op.in]: uniqueSubjectCodes },
      isActive: true,
    },
    attributes: ['subjectCode'],
    raw: true,
  });
  const validSubjectSet = new Set(validSubjects.map(s => s.subjectCode));
  uniqueSubjectCodes.length = 0;

  // Use unnest+JOIN to hit unique index (school_udise_code, grade, gender, subject_code, medium, assessment_id)
  const existingSubjectLevelData = await sequelize.query(
    `SELECT asd.school_udise_code AS "schoolUdiseCode", asd.grade, asd.gender, asd.subject_code AS "subjectCode", asd.medium
     FROM assessment.assessment_subject_data asd
     INNER JOIN (
       SELECT * FROM unnest($1::text[], $2::int[], $3::text[], $4::text[], $5::text[])
       AS t(school_udise_code, grade, gender, subject_code, medium)
     ) v ON asd.school_udise_code = v.school_udise_code
       AND asd.grade = v.grade
       AND asd.gender = v.gender
       AND asd.subject_code = v.subject_code
       AND asd.medium = v.medium
     WHERE asd.assessment_id = $6`,
    {
      bind: [udiseArr, gradeArr, genderArr, subjectArr, mediumArr, assessmentId],
      type: QueryTypes.SELECT,
    },
  );

  udiseArr.length = 0;
  gradeArr.length = 0;
  genderArr.length = 0;
  subjectArr.length = 0;
  mediumArr.length = 0;

  const existingSubjectLevelSet = new Set(
    existingSubjectLevelData.map(item =>
      `${item.schoolUdiseCode}|${item.grade}|${item.gender}|${item.subjectCode}|${item.medium}`,
    ),
  );
  existingSubjectLevelData.length = 0;

  data.forEach((item, i) => {
    // Validate grade based on allowed grades
    if (!allowedGrades.includes(item.grade)) {
      errors.push({
        index: i,
        message: `For ${assessmentType} assessment type, grade must be one of: ${allowedGrades.join(', ')}. Received: ${item.grade}`,
      });
    }

    // Validate school UDISE code exists
    if (!validSchoolSet.has(item.udise_code)) {
      errors.push({
        index: i,
        message: `School UDISE code does not exist: ${item.udise_code}`,
      });
    }

    // Validate subject code exists
    if (!validSubjectSet.has(item.subject_code)) {
      errors.push({
        index: i,
        message: `Subject code does not exist: ${item.subject_code}`,
      });
    }

    // Validate medium code is in applicable medium codes
    if (!applicableMediumCodes.includes(item.medium)) {
      errors.push({
        index: i,
        message: `Medium '${item.medium}' is not in the applicable medium codes for this assessment. Applicable medium codes: ${applicableMediumCodes.join(', ')}`,
      });
    }

    // Validate that subject-level data exists for this combination
    const combinationKey = `${item.udise_code}|${item.grade}|${item.gender}|${item.subject_code}|${item.medium}`;
    if (!existingSubjectLevelSet.has(combinationKey)) {
      errors.push({
        index: i,
        message: `Subject-level data does not exist for udise_code: ${item.udise_code}, grade: ${item.grade}, gender: ${item.gender}, subject_code: ${item.subject_code}, medium: ${item.medium}. Please upload subject-level data first.`,
      });
    }

    // Validate benchmark data only if benchmark is allowed
    if (isBenchmarkAllowed) {
      if (!item.count_students_achieving_benchmark) {
        errors.push({
          index: i,
          message: 'count_students_achieving_benchmark is required for this assessment type',
        });
      } else {
        // Validate benchmark count array length matches
        const actualBenchmarkCount = item.count_students_achieving_benchmark.length;
        if (actualBenchmarkCount !== expectedBenchmarkCount) {
          errors.push({
            index: i,
            message: `count_students_achieving_benchmark array length (${actualBenchmarkCount}) does not match expected length (${expectedBenchmarkCount}) from assessment percentage_benchmark.lo_level`,
          });
        }
      }
    } else if (item.count_students_achieving_benchmark) {
      // If benchmark is not allowed but provided, return error
      errors.push({
        index: i,
        message: 'count_students_achieving_benchmark is not allowed for this assessment type',
      });
    }
  });

  validSchoolSet.clear();
  validSubjectSet.clear();
  existingSubjectLevelSet.clear();

  return {
    valid: errors.length === 0,
    errors,
  };
};

/**
 * Processes and stores LO-level assessment data
 */
const processLoLevelUpload = async (data, assessment) => {
  try {
    const { assessmentId, assessmentType } = assessment;

    const dbRecords = data.map((item) => {
      const record = {
        assessmentId,
        schoolUdiseCode: item.udise_code,
        grade: item.grade,
        gender: item.gender,
        subjectCode: item.subject_code,
        medium: item.medium,
        loId: item.lo_id || null,
        loDescription: item.lo_description,
        assessmentType,
        avgPercent: item.avg_percent,
        studentAchievingBenchmarkCount: item.count_students_achieving_benchmark,
      };

      return record;
    });

    await AssessmentLoData.bulkCreate(dbRecords, {
      updateOnDuplicate: [
        'loId',
        'avgPercent',
        'studentAchievingBenchmarkCount',
        'medium',
        'updatedAt',
      ],
      conflictFields: [
        'schoolUdiseCode',
        'grade',
        'gender',
        'subjectCode',
        'loDescription',
        'medium',
        'assessmentId',
      ],
    });

    await AssessmentLoDataHistory.bulkCreate(dbRecords);

    return { success: true, recordsProcessed: data.length };
  } catch (error) {
    logger.error('Error processing LO-level upload:', error);
    throw error;
  }
};

/**
 * Closes an assessment session by updating status to 'closed'
 */
const closeAssessmentSession = async (assessmentId) => {
  try {
    // Check if assessment exists
    const assessment = await AssessmentSession.findOne({
      where: {
        assessmentId,
      },
    });

    if (!assessment) {
      return {
        success: false,
        error: 'NOT_FOUND',
        message: 'Assessment ID not found.',
      };
    }

    // Check if assessment is already closed
    if (assessment.status === 'closed') {
      return {
        success: false,
        error: 'BAD_REQUEST',
        message: 'Assessment session is already completed',
      };
    }

    // Update status to closed
    await assessment.update({
      status: 'closed',
    });

    return {
      success: true,
      message: 'Upload session closed successfully.',
    };
  } catch (error) {
    logger.error('Error closing assessment session:', error);
    throw error;
  }
};

/**
 * Validates and fetches assessment session by assessmentId
 * Used for upload routes to verify assessment exists and is active
 */
const validateAndGetAssessment = async (assessmentId, stateId, requireActive = true) => {
  try {
    const whereClause = {
      assessmentId,
      stateId,
    };

    if (requireActive) {
      whereClause.status = 'in_progress';
    }

    const assessment = await AssessmentSession.findOne({
      where: whereClause,
      raw: true,
    });

    if (!assessment) {
      return {
        valid: false,
        error: requireActive ? 'FORBIDDEN' : 'NOT_FOUND',
        message: requireActive
          ? 'Invalid or inactive assessment ID'
          : 'Assessment ID not found',
      };
    }

    return {
      valid: true,
      assessment,
    };
  } catch (error) {
    logger.error('Error validating assessment:', error);
    throw error;
  }
};

module.exports = {
  validateAssessmentRegistration,
  registerAssessment,
  validateAndGetAssessment,
  validateSubjectLevelUpload,
  processSubjectLevelUpload,
  validateLoLevelUpload,
  processLoLevelUpload,
  closeAssessmentSession,
};
