const { Router } = require('express');
const JoiBase = require('@hapi/joi');
const JoiDate = require('@hapi/joi-date');

const Joi = JoiBase.extend(JoiDate);
const {
  TeacherAttendance,
  TeacherAttendanceV2,
  StudentAttendance,
  StudentAttendanceV2,
  SchoolEnrollmentUpdateTemp,
  SchoolEnrollmentUpdateHistory,
  SchoolEnrollmentUpdateTempV2,
  SchoolEnrollmentUpdateHistoryV2,
  SchoolEnrollmentUpdateTempTeacherV2,
  SchoolEnrollmentUpdateHistoryTeacherV2,
} = require('../model');
const oauthMiddleware = require('../../oauth/middleware');
const logger = require('../../utils/logger');

const router = Router();

// V2 only: attendance date must be valid calendar date (YYYY-MM-DD) and not in future
const validateAttendanceDateV2 = (value, helper) => {
  const str = typeof value === 'string' ? value : (value && value.toISOString ? value.toISOString().slice(0, 10) : '');
  if (!str || str.length !== 10) return value;
  const parts = str.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return helper.message('Attendance date must be in YYYY-MM-DD format');
  }
  const [y, m, d] = parts;
  const date = new Date(y, m - 1, d);
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) {
    return helper.message(`"${str}" is not a valid calendar date`);
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  date.setHours(0, 0, 0, 0);
  if (date > today) {
    return helper.message('Attendance date cannot be in the future');
  }
  return value;
};

const teacherAttendanceSchema = Joi.array().items(Joi.object({
  udiseCode: Joi.string().length(11).required(),
  attendanceDate: Joi.date().format('YYYY-MM-DD').required(),
  totalTeachersMarked: Joi.number().integer().min(0).required(),
  totalTeachersPresent: Joi.number().integer().min(0).required(),
  totalTeachersAbsent: Joi.number().integer().min(0).required(),
})).min(1).max(1000)
  .custom((value, helper) => {
    const teacherAttendance = new Set();
    // eslint-disable-next-line no-restricted-syntax
    for (const item of value) {
      const combination = [item.udiseCode, item.attendanceDate].join('|');
      if (teacherAttendance.has(combination)) {
        return helper.message(`Only one submission per UDISE Code and Attendance Date combination is allowed in a single request. Please remove duplicates and try again. Received duplicates for udiseCode: ${item.udiseCode}, attendanceDate: ${item.attendanceDate}`);
      }
      teacherAttendance.add(combination);
    }
    return value;
  });

// V2 Schema with onDuty field
const teacherAttendanceV2Schema = Joi.array().items(Joi.object({
  udiseCode: Joi.string().length(11).required(),
  attendanceDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required().custom(validateAttendanceDateV2),
  totalTeachersMarked: Joi.number().integer().min(0).max(500).required(),
  totalTeachersPresent: Joi.number().integer().min(0).max(500).required(),
  totalTeachersAbsent: Joi.number().integer().min(0).max(500).required(),
  totalTeachersOnDuty: Joi.number().integer().min(0).max(500).required(),
}).custom((value, helper) => {
  const { totalTeachersMarked, totalTeachersPresent, totalTeachersAbsent, totalTeachersOnDuty } = value;
  const total = totalTeachersPresent + totalTeachersAbsent + totalTeachersOnDuty;
  if (total > totalTeachersMarked) {
    return helper.message(
      `Sum of totalTeachersPresent (${totalTeachersPresent}) + totalTeachersAbsent (${totalTeachersAbsent}) + totalTeachersOnDuty (${totalTeachersOnDuty}) = ${total} cannot be greater than totalTeachersMarked (${totalTeachersMarked})`
    );
  }
  return value;
})).min(1).max(1000)
  .custom((value, helper) => {
    const teacherAttendance = new Set();
    // eslint-disable-next-line no-restricted-syntax
    for (const item of value) {
      const combination = [item.udiseCode, item.attendanceDate].join('|');
      if (teacherAttendance.has(combination)) {
        return helper.message(`Only one submission per UDISE Code and Attendance Date combination is allowed in a single request. Please remove duplicates and try again. Received duplicates for udiseCode: ${item.udiseCode}, attendanceDate: ${item.attendanceDate}`);
      }
      teacherAttendance.add(combination);
    }
    return value;
  });

const studentAttendanceSchema = Joi.array().items(Joi.object({
  udiseCode: Joi.string().length(11).required(),
  attendanceDate: Joi.date().format('YYYY-MM-DD').required(),
  totalStudentsPresent: Joi.number().integer().min(0).required(),
  totalStudentsAbsent: Joi.number().integer().min(0).required(),
})).min(1).max(1000)
  .custom((value, helper) => {
    const studentAttendance = new Set();
    // eslint-disable-next-line no-restricted-syntax
    for (const item of value) {
      const combination = [item.udiseCode, item.attendanceDate].join('|');
      if (studentAttendance.has(combination)) {
        return helper.message(`Only one submission per UDISE Code and Attendance Date combination is allowed in a single request. Please remove duplicates and try again. Received duplicates for udiseCode: ${item.udiseCode}, attendanceDate: ${item.attendanceDate}`);
      }
      studentAttendance.add(combination);
    }
    return value;
  });

// A social category field is either a number, or explicitly null — but within one
// socialCategory object, all four fields must share the same null-ness (all numbers or all null).
const socialCategoryFieldSchema = Joi.number().integer().min(0).max(1000).allow(null).required();

const socialCategorySchema = Joi.object({
  General: socialCategoryFieldSchema,
  SC: socialCategoryFieldSchema,
  ST: socialCategoryFieldSchema,
  OBC: socialCategoryFieldSchema,
})
  .unknown(false)
  .optional()
  .custom((value, helper) => {
    if (!value) return value;
    const fields = [value.General, value.SC, value.ST, value.OBC];
    const nullCount = fields.filter((f) => f === null).length;
    if (nullCount > 0 && nullCount < 4) {
      return helper.message(
        'If any socialCategory field is null, all four fields (General, SC, ST, OBC) must be null.',
      );
    }
    return value;
  });

const isSocialCategoryNull = (sc) => !!sc && sc.General === null;

// V2 Schema with gender and social category structure
const studentAttendanceV2Schema = Joi.array().items(Joi.object({
  udiseCode: Joi.string().length(11).required(),

  attendanceDate: Joi.string().pattern(/^\d{4}-\d{2}-\d{2}$/).required().custom(validateAttendanceDateV2),

  grade: Joi.number().integer().min(1).max(12)
  .required(),

  totalPresent: Joi.object({
    gender: Joi.object({
      Male: Joi.number().integer().min(0).max(1000).required(),
      Female: Joi.number().integer().min(0).max(1000).required(),
      Transgender: Joi.number().integer().min(0).max(1000).required(),
    }).unknown(false).required(),

    socialCategory: socialCategorySchema,
  }).required(),

  totalAbsent: Joi.object({
    gender: Joi.object({
      Male: Joi.number().integer().min(0).max(1000).required(),
      Female: Joi.number().integer().min(0).max(1000).required(),
      Transgender: Joi.number().integer().min(0).max(1000).required(),
    }).unknown(false).required(),

    socialCategory: socialCategorySchema,
  }).required(),
}).custom((value, helper) => {
  const presentHasSC = !!value.totalPresent.socialCategory;
  const absentHasSC = !!value.totalAbsent.socialCategory;

  if (presentHasSC !== absentHasSC) {
    return helper.message(
      `Social category data must be provided for both totalPresent and totalAbsent. ` +
      `Either include it in both or omit it from both.`
    );
  }

  if (presentHasSC && absentHasSC) {
    const presentIsNull = isSocialCategoryNull(value.totalPresent.socialCategory);
    const absentIsNull = isSocialCategoryNull(value.totalAbsent.socialCategory);
    if (presentIsNull !== absentIsNull) {
      return helper.message(
        `If socialCategory is null for totalPresent, it must also be null for totalAbsent (and vice versa).`
      );
    }
  }

  // Validate totalPresent: sum of social categories = sum of genders (skipped when null)
  if (value.totalPresent.socialCategory && !isSocialCategoryNull(value.totalPresent.socialCategory)) {
    const genderSum = value.totalPresent.gender.Male
      + value.totalPresent.gender.Female
      + value.totalPresent.gender.Transgender;
    const socialCategorySum = value.totalPresent.socialCategory.General
      + value.totalPresent.socialCategory.SC
      + value.totalPresent.socialCategory.ST
      + value.totalPresent.socialCategory.OBC;

    if (genderSum !== socialCategorySum) {
      return helper.message(
        `For totalPresent: sum of socialCategory (${socialCategorySum}) must equal sum of gender (${genderSum}). ` +
        `Gender breakdown: Male=${value.totalPresent.gender.Male}, Female=${value.totalPresent.gender.Female}, Transgender=${value.totalPresent.gender.Transgender}. ` +
        `Social category breakdown: General=${value.totalPresent.socialCategory.General}, SC=${value.totalPresent.socialCategory.SC}, ST=${value.totalPresent.socialCategory.ST}, OBC=${value.totalPresent.socialCategory.OBC}`
      );
    }
  }

  // Validate totalAbsent: sum of social categories = sum of genders (skipped when null)
  if (value.totalAbsent.socialCategory && !isSocialCategoryNull(value.totalAbsent.socialCategory)) {
    const genderSum = value.totalAbsent.gender.Male
      + value.totalAbsent.gender.Female
      + value.totalAbsent.gender.Transgender;
    const socialCategorySum = value.totalAbsent.socialCategory.General
      + value.totalAbsent.socialCategory.SC
      + value.totalAbsent.socialCategory.ST
      + value.totalAbsent.socialCategory.OBC;

    if (genderSum !== socialCategorySum) {
      return helper.message(
        `For totalAbsent: sum of socialCategory (${socialCategorySum}) must equal sum of gender (${genderSum}). ` +
        `Gender breakdown: Male=${value.totalAbsent.gender.Male}, Female=${value.totalAbsent.gender.Female}, Transgender=${value.totalAbsent.gender.Transgender}. ` +
        `Social category breakdown: General=${value.totalAbsent.socialCategory.General}, SC=${value.totalAbsent.socialCategory.SC}, ST=${value.totalAbsent.socialCategory.ST}, OBC=${value.totalAbsent.socialCategory.OBC}`
      );
    }
  }

  return value;
}))
.min(1)
.max(1000)
.custom((value, helper) => {
  const studentAttendance = new Set();

  for (const item of value) {
    const combination = [item.udiseCode, item.attendanceDate, item.grade].join('|');
    if (studentAttendance.has(combination)) {
      return helper.message(
        `Only one submission per UDISE Code, Attendance Date, and Grade combination is allowed in a single request. ` +
        `Received duplicate for udiseCode: ${item.udiseCode}, attendanceDate: ${item.attendanceDate}, grade: ${item.grade}`
      );
    }
    studentAttendance.add(combination);
  }
  return value;
});

const enrollmentUpdateSchema = Joi.array().items(Joi.object({
  udiseCode: Joi.string().length(11).required(),
  totalStudents: Joi.number().integer().min(0),
  totalTeachers: Joi.number().integer().min(0),
})).min(1).max(1000)
  .custom((value, helper) => {
    const udiseCodes = new Set();
    // eslint-disable-next-line no-restricted-syntax
    for (const item of value) {
      if (udiseCodes.has(item.udiseCode)) {
        return helper.message(`Only one submission per UDISE Code is allowed in a single request. Please remove duplicates and try again. Received duplicates for udiseCode: ${item.udiseCode}`);
      }
      udiseCodes.add(item.udiseCode);
    }
    return value;
  });

// V2 Schema with grade, gender and social category structure
const enrollmentUpdateV2Schema = Joi.array().items(Joi.object({
  udiseCode: Joi.string().length(11).required(),

  gradeWiseEnrollment: Joi.array().items(Joi.object({
    grade: Joi.number().integer().min(1).max(12)
      .required(),

    gender: Joi.object({
      Male: Joi.number().integer().min(0).max(1000).required(),
      Female: Joi.number().integer().min(0).max(1000).required(),
      Transgender: Joi.number().integer().min(0).max(1000).required(),
    }).unknown(false).required(),

    socialCategory: Joi.object({
      General: Joi.number().integer().min(0).max(1000).required(),
      SC: Joi.number().integer().min(0).max(1000).required(),
      ST: Joi.number().integer().min(0).max(1000).required(),
      OBC: Joi.number().integer().min(0).max(1000).required(),
    })
      .unknown(false)
      .optional(),

  }).unknown(false).custom((value, helper) => {
    // Validate: sum of gender = sum of social categories
    if (value.socialCategory) {
      const genderSum = value.gender.Male + value.gender.Female + value.gender.Transgender;
      const socialCategorySum = value.socialCategory.General 
        + value.socialCategory.SC 
        + value.socialCategory.ST 
        + value.socialCategory.OBC;
      
      if (genderSum !== socialCategorySum) {
        return helper.message(
          `For grade ${value.grade}: sum of socialCategory (${socialCategorySum}) must equal sum of gender (${genderSum}). ` +
          `Gender breakdown: Male=${value.gender.Male}, Female=${value.gender.Female}, Transgender=${value.gender.Transgender}. ` +
          `Social category breakdown: General=${value.socialCategory.General}, SC=${value.socialCategory.SC}, ST=${value.socialCategory.ST}, OBC=${value.socialCategory.OBC}`
        );
      }
    }
    return value;
  }))
    .min(1)
    .max(12)
    .required()
    .custom((value, helper) => {
      const grades = new Set();
      for (const item of value) {
        if (grades.has(item.grade)) {
          return helper.message(
            `Only one entry per grade is allowed. Received duplicate for grade: ${item.grade}`
          );
        }
        grades.add(item.grade);
      }
      return value;
    }),

  totalTeachers: Joi.number().integer().min(0).max(500).required(),

}))
.min(1)
.max(500)
.custom((value, helper) => {
  const udiseCodes = new Set();
  for (const item of value) {
    if (udiseCodes.has(item.udiseCode)) {
      return helper.message(
        `Only one submission per UDISE Code is allowed. Received duplicate for udiseCode: ${item.udiseCode}`
      );
    }
    udiseCodes.add(item.udiseCode);
  }
  return value;
});

router.post(
  '/v1/states/:stateId/schools/teacher-attendance/bulk',
  oauthMiddleware.authenticateToken,
  async (req, res) => {
    const { stateId } = req.params;
    const {
      value: attendances,
      error: validationError,
    } = teacherAttendanceSchema.validate(req.body);
    if (validationError) {
      return res.status(400).json({ error: 'invalid_request_body', details: validationError.details.map((i) => i.message).join(',') });
    }
    try {
      const isAllValid = attendances.every((a) => a.udiseCode.startsWith(stateId));
      if (!isAllValid) {
        return res.status(423).json({ error: 'invalid_records', details: 'UDISE Code should begin with the State ID. Please remove records with invalid UDISE Codes and try again.' });
      }
      await TeacherAttendance.bulkCreate(attendances, {
        updateOnDuplicate: ['totalTeachersMarked', 'totalTeachersPresent', 'totalTeachersAbsent', 'updatedAt'],
      });
      return res.sendStatus(200);
    } catch (error) {
      logger.error('Error inserting/updating teacher attendance records:', error);
      return res.status(500).json({ error: 'server_error' });
    }
  },
);

// V2 Route with onDuty field
router.post(
  '/v2/states/:stateId/schools/teacher-attendance/bulk',
  oauthMiddleware.authenticateToken,
  async (req, res) => {
    const { stateId } = req.params;
    const {
      value: attendances,
      error: validationError,
    } = teacherAttendanceV2Schema.validate(req.body);
    if (validationError) {
      return res.status(400).json({ error: 'invalid_request_body', details: validationError.details.map((i) => i.message).join(',') });
    }
    try {
      const isAllValid = attendances.every((a) => a.udiseCode.startsWith(stateId));
      if (!isAllValid) {
        return res.status(423).json({ error: 'invalid_records', details: 'UDISE Code should begin with the State ID. Please remove records with invalid UDISE Codes and try again.' });
      }
      await TeacherAttendanceV2.bulkCreate(attendances, {
        updateOnDuplicate: ['totalTeachersMarked', 'totalTeachersPresent', 'totalTeachersAbsent', 'totalTeachersOnDuty', 'updatedAt'],
      });
      return res.sendStatus(200);
    } catch (error) {
      logger.error('Error inserting/updating teacher attendance v2 records:', error);
      return res.status(500).json({ error: 'server_error' });
    }
  },
);

router.post(
  '/v1/states/:stateId/schools/student-attendance/bulk',
  oauthMiddleware.authenticateToken,
  async (req, res) => {
    const { stateId } = req.params;
    const {
      value: attendances,
      error: validationError,
    } = studentAttendanceSchema.validate(req.body);
    if (validationError) {
      return res.status(400).json({ error: 'invalid_request_body', details: validationError.details.map((i) => i.message).join(',') });
    }
    try {
      const isAllValid = attendances.every((a) => a.udiseCode.startsWith(stateId));
      if (!isAllValid) {
        return res.status(423).json({ error: 'invalid_records', details: 'UDISE Code should begin with the State ID. Please remove records with invalid UDISE Codes and try again.' });
      }
      await StudentAttendance.bulkCreate(attendances, {
        updateOnDuplicate: ['totalStudentsPresent', 'totalStudentsAbsent', 'updatedAt'],
      });
      return res.sendStatus(200);
    } catch (error) {
      logger.error('Error inserting/updating student attendance records:', error);
      return res.status(500).json({ error: 'server_error' });
    }
  },
);

router.post(
  '/v2/states/:stateId/schools/student-attendance/bulk',
  oauthMiddleware.authenticateToken,
  async (req, res) => {
    const { stateId } = req.params;
    const {
      value: attendances,
      error: validationError,
    } = studentAttendanceV2Schema.validate(req.body);
    if (validationError) {
      return res.status(400).json({ error: 'invalid_request_body', details: validationError.details.map((i) => i.message).join(',') });
    }
    try {
      const isAllValid = attendances.every((a) => a.udiseCode.startsWith(stateId));
      if (!isAllValid) {
        return res.status(423).json({ error: 'invalid_records', details: 'UDISE Code should begin with the State ID. Please remove records with invalid UDISE Codes and try again.' });
      }
      const processedRecords = attendances.map((attendance) => {
        const sc = attendance.totalPresent.socialCategory;
        return {
          udiseCode: attendance.udiseCode,
          attendanceDate: attendance.attendanceDate,
          grade: attendance.grade,
          malePresent: attendance.totalPresent.gender.Male,
          maleAbsent: attendance.totalAbsent.gender.Male,
          femalePresent: attendance.totalPresent.gender.Female,
          femaleAbsent: attendance.totalAbsent.gender.Female,
          transgenderPresent: attendance.totalPresent.gender.Transgender,
          transgenderAbsent: attendance.totalAbsent.gender.Transgender,
          generalPresent: sc ? sc.General : null,
          generalAbsent: sc ? attendance.totalAbsent.socialCategory.General : null,
          scPresent: sc ? sc.SC : null,
          scAbsent: sc ? attendance.totalAbsent.socialCategory.SC : null,
          stPresent: sc ? sc.ST : null,
          stAbsent: sc ? attendance.totalAbsent.socialCategory.ST : null,
          obcPresent: sc ? sc.OBC : null,
          obcAbsent: sc ? attendance.totalAbsent.socialCategory.OBC : null,
        };
      });
      await StudentAttendanceV2.bulkCreate(processedRecords, {
        updateOnDuplicate: [
          'malePresent', 'maleAbsent',
          'femalePresent', 'femaleAbsent',
          'transgenderPresent', 'transgenderAbsent',
          'generalPresent', 'generalAbsent',
          'scPresent', 'scAbsent',
          'stPresent', 'stAbsent',
          'obcPresent', 'obcAbsent',
          'updatedAt',
        ],
      });
      return res.sendStatus(200);
    } catch (error) {
      logger.error('Error inserting/updating student attendance v2 records:', error);
      return res.status(500).json({ error: 'server_error' });
    }
  },
);

router.patch(
  '/v1/states/:stateId/schools/info-update',
  oauthMiddleware.authenticateToken,
  async (req, res) => {
    const { stateId } = req.params;
    const {
      value: updates,
      error: validationError,
    } = enrollmentUpdateSchema.validate(req.body);
    if (validationError) {
      return res.status(400).json({ error: 'invalid_request_body', details: validationError.details.map((i) => i.message).join(',') });
    }
    try {
      const isAllValid = updates.every((u) => u.udiseCode.startsWith(stateId));
      if (!isAllValid) {
        return res.status(423).json({ error: 'invalid_records', details: 'UDISE Code should begin with the State ID. Please remove records with invalid UDISE Codes and try again.' });
      }
      await SchoolEnrollmentUpdateTemp.bulkCreate(updates, {
        updateOnDuplicate: ['totalStudents', 'totalTeachers', 'updatedAt'],
      });
      await SchoolEnrollmentUpdateHistory.bulkCreate(updates);
      return res.sendStatus(200);
    } catch (error) {
      logger.error('Error inserting updates:', error);
      return res.status(500).json({ error: 'server_error' });
    }
  },
);

// V2 Route with dimension-based structure
router.patch(
  '/v2/states/:stateId/schools/info-update',
  oauthMiddleware.authenticateToken,
  async (req, res) => {
    const { stateId } = req.params;
    const {
      value: updates,
      error: validationError,
    } = enrollmentUpdateV2Schema.validate(req.body);
    if (validationError) {
      return res.status(400).json({ error: 'invalid_request_body', details: validationError.details.map((i) => i.message).join(',') });
    }
    try {
      const isAllValid = updates.every((u) => u.udiseCode.startsWith(stateId));
      if (!isAllValid) {
        return res.status(423).json({ error: 'invalid_records', details: 'UDISE Code should begin with the State ID. Please remove records with invalid UDISE Codes and try again.' });
      }
      // Transform nested JSON to dimension-based structure
      const processedStudentRecords = [];
      const processedTeacherRecords = [];
      updates.forEach((update) => {
        // Store teacher data separately (school level)
        processedTeacherRecords.push({
          udiseCode: update.udiseCode,
          totalTeachers: update.totalTeachers,
        });
        // Process each grade entry for students
        update.gradeWiseEnrollment.forEach((gradeEntry) => {
          const gradeBase = {
            udiseCode: update.udiseCode,
            grade: gradeEntry.grade,
          };
          // Create rows for gender dimensions
          ['Male', 'Female', 'Transgender'].forEach((genderKey) => {
            const genderCode = genderKey === 'Male' ? 'M' : genderKey === 'Female' ? 'F' : 'T';
            processedStudentRecords.push({
              ...gradeBase,
              dimensionType: 'gender',
              dimensionValue: genderCode,
              studentCount: gradeEntry.gender[genderKey],
            });
          });
          // Create rows for social category dimensions (if provided)
          if (gradeEntry.socialCategory) {
            ['General', 'SC', 'ST', 'OBC'].forEach((category) => {
              processedStudentRecords.push({
                ...gradeBase,
                dimensionType: 'social_category',
                dimensionValue: category,
                studentCount: gradeEntry.socialCategory[category],
              });
            });
          }
        });
      });
      // Insert student data
      await SchoolEnrollmentUpdateTempV2.bulkCreate(processedStudentRecords, {
        updateOnDuplicate: ['studentCount', 'updatedAt'],
      });
      await SchoolEnrollmentUpdateHistoryV2.bulkCreate(processedStudentRecords);
      // Insert teacher data
      await SchoolEnrollmentUpdateTempTeacherV2.bulkCreate(processedTeacherRecords, {
        updateOnDuplicate: ['totalTeachers', 'updatedAt'],
      });
      await SchoolEnrollmentUpdateHistoryTeacherV2.bulkCreate(processedTeacherRecords);
      return res.sendStatus(200);
    } catch (error) {
      logger.error('Error inserting v2 updates:', error);
      return res.status(500).json({ error: 'server_error' });
    }
  },
);

module.exports = router;
