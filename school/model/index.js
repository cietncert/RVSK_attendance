/* eslint-disable max-classes-per-file */
const { Model, DataTypes } = require('sequelize');
const sequelize = require('../../utils/sequelize');

class TeacherAttendance extends Model {}
TeacherAttendance.init(
  {
    udiseCode: {
      type: DataTypes.STRING,
      allowNull: false,
      primaryKey: true,
      field: 'udise_code',
    },
    attendanceDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      primaryKey: true,
      field: 'attendance_date',
    },
    totalTeachersMarked: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'total_teachers_marked',
    },
    totalTeachersPresent: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'total_teachers_present',
    },
    totalTeachersAbsent: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'total_teachers_absent',
    },
  },
  {
    sequelize,
    modelName: 'TeacherAttendance',
    tableName: 'teacher_attendance',
    schema: 'attendance',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
  },
);

// V2 Model with onDuty field
class TeacherAttendanceV2 extends Model {}
TeacherAttendanceV2.init(
  {
    udiseCode: {
      type: DataTypes.STRING(11),
      allowNull: false,
      primaryKey: true,
      field: 'udise_code',
    },
    attendanceDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      primaryKey: true,
      field: 'attendance_date',
    },
    totalTeachersMarked: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'total_teachers_marked',
    },
    totalTeachersPresent: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'total_teachers_present',
    },
    totalTeachersAbsent: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'total_teachers_absent',
    },
    totalTeachersOnDuty: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'total_teachers_on_duty',
    },
  },
  {
    sequelize,
    modelName: 'TeacherAttendanceV2',
    tableName: 'teacher_attendance_v2',
    schema: 'attendance',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
  },
);

class StudentAttendance extends Model {}
StudentAttendance.init(
  {
    udiseCode: {
      type: DataTypes.STRING,
      allowNull: false,
      primaryKey: true,
      field: 'udise_code',
    },
    attendanceDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      primaryKey: true,
      field: 'attendance_date',
    },
    totalStudentsPresent: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'total_students_present',
    },
    totalStudentsAbsent: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'total_students_absent',
    },
  },
  {
    sequelize,
    modelName: 'StudentAttendance',
    tableName: 'student_attendance',
    schema: 'attendance',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
  },
);

// V2 Model — full wide columnar (Approach 3)
class StudentAttendanceV2 extends Model {}
StudentAttendanceV2.init(
  {
    udiseCode: {
      type: DataTypes.STRING(11),
      primaryKey: true,
      field: 'udise_code',
    },
    attendanceDate: {
      type: DataTypes.DATEONLY,
      primaryKey: true,
      field: 'attendance_date',
    },
    grade: {
      type: DataTypes.INTEGER,
      primaryKey: true,
    },
    malePresent: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'male_present',
    },
    maleAbsent: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'male_absent',
    },
    femalePresent: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'female_present',
    },
    femaleAbsent: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'female_absent',
    },
    transgenderPresent: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'transgender_present',
    },
    transgenderAbsent: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'transgender_absent',
    },
    generalPresent: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'general_present',
    },
    generalAbsent: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'general_absent',
    },
    scPresent: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'sc_present',
    },
    scAbsent: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'sc_absent',
    },
    stPresent: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'st_present',
    },
    stAbsent: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'st_absent',
    },
    obcPresent: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'obc_present',
    },
    obcAbsent: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'obc_absent',
    },
  },
  {
    sequelize,
    modelName: 'StudentAttendanceV2',
    tableName: 'student_attendance_v2',
    schema: 'attendance',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
  },
);

class School extends Model {}

School.init(
  {
    udiseCode: {
      type: DataTypes.STRING,
      allowNull: false,
      primaryKey: true,
      field: 'udise_code',
    },
    schoolName: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'school_name',
    },
    clusterId: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'cluster_id',
    },
    clusterName: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'cluster_name',
    },
    blockId: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'block_id',
    },
    blockName: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'block_name',
    },
    districtId: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'district_id',
    },
    districtName: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'district_name',
    },
    stateId: {
      type: DataTypes.CHAR(2),
      allowNull: false,
      field: 'state_id',
    },
    stateName: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'state_name',
    },
    latitude: {
      type: DataTypes.FLOAT,
      allowNull: true,
    },
    longitude: {
      type: DataTypes.FLOAT,
      allowNull: true,
    },
    schoolManagement: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'school_management',
    },
    schoolType: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'school_type',
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: true,
      field: 'is_active',
    },
    totalStudents: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'total_students',
    },
    totalTeachers: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'total_teachers',
    },
    enrollmentUpdatedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'enrollment_updated_at',
    },
  },
  {
    sequelize,
    modelName: 'School',
    tableName: 'school',
    schema: 'rvsk_masters',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
  },
);

class SchoolEnrollmentUpdateTemp extends Model {}
SchoolEnrollmentUpdateTemp.init(
  {
    udiseCode: {
      type: DataTypes.STRING,
      primaryKey: true,
      allowNull: false,
      field: 'udise_code',
    },
    totalStudents: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'total_students',
    },
    totalTeachers: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'total_teachers',
    },
  },
  {
    sequelize,
    modelName: 'SchoolEnrollmentUpdateTemp',
    tableName: 'school_enrollment_update_temp',
    schema: 'enrollment',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
  },
);

class SchoolEnrollmentUpdateHistory extends Model {}
SchoolEnrollmentUpdateHistory.init(
  {
    id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
      autoIncrement: true,
      field: 'id',
    },
    udiseCode: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'udise_code',
    },
    totalStudents: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'total_students',
    },
    totalTeachers: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'total_teachers',
    },
  },
  {
    sequelize,
    modelName: 'SchoolEnrollmentUpdateHistory',
    tableName: 'school_enrollment_update_history',
    schema: 'enrollment',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
  },
);

// V2 Model with dimension-based structure (students only)
class SchoolEnrollment extends Model {}
SchoolEnrollment.init(
  {
    udiseCode: {
      type: DataTypes.STRING(11),
      primaryKey: true,
      field: 'udise_code',
    },
    grade: {
      type: DataTypes.INTEGER,
      primaryKey: true,
    },
    dimensionType: {
      type: DataTypes.STRING(20),
      primaryKey: true,
      field: 'dimension_type',
    },
    dimensionValue: {
      type: DataTypes.STRING(30),
      primaryKey: true,
      field: 'dimension_value',
    },
    studentCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'student_count',
    },
  },
  {
    sequelize,
    modelName: 'SchoolEnrollment',
    tableName: 'school_enrollment',
    schema: 'enrollment',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
  },
);

// V2 Teacher Model (school level)
class SchoolEnrollmentTeacher extends Model {}
SchoolEnrollmentTeacher.init(
  {
    udiseCode: {
      type: DataTypes.STRING(11),
      primaryKey: true,
      field: 'udise_code',
    },
    totalTeachers: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'total_teachers',
    },
  },
  {
    sequelize,
    modelName: 'SchoolEnrollmentTeacher',
    tableName: 'school_enrollment_teacher',
    schema: 'enrollment',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
  },
);

// V2 Models with dimension-based structure (students only)
class SchoolEnrollmentUpdateTempV2 extends Model {}
SchoolEnrollmentUpdateTempV2.init(
  {
    udiseCode: {
      type: DataTypes.STRING(11),
      primaryKey: true,
      field: 'udise_code',
    },
    grade: {
      type: DataTypes.INTEGER,
      primaryKey: true,
    },
    dimensionType: {
      type: DataTypes.STRING(20),
      primaryKey: true,
      field: 'dimension_type',
    },
    dimensionValue: {
      type: DataTypes.STRING(30),
      primaryKey: true,
      field: 'dimension_value',
    },
    studentCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'student_count',
    },
  },
  {
    sequelize,
    modelName: 'SchoolEnrollmentUpdateTempV2',
    tableName: 'school_enrollment_update_temp_v2',
    schema: 'enrollment',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
  },
);

class SchoolEnrollmentUpdateHistoryV2 extends Model {}
SchoolEnrollmentUpdateHistoryV2.init(
  {
    id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
      autoIncrement: true,
      field: 'id',
    },
    udiseCode: {
      type: DataTypes.STRING(11),
      allowNull: false,
      field: 'udise_code',
    },
    grade: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    dimensionType: {
      type: DataTypes.STRING(20),
      allowNull: false,
      field: 'dimension_type',
    },
    dimensionValue: {
      type: DataTypes.STRING(30),
      allowNull: false,
      field: 'dimension_value',
    },
    studentCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'student_count',
    },
  },
  {
    sequelize,
    modelName: 'SchoolEnrollmentUpdateHistoryV2',
    tableName: 'school_enrollment_update_history_v2',
    schema: 'enrollment',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
  },
);

// V2 Teacher tables (school level)
class SchoolEnrollmentUpdateTempTeacherV2 extends Model {}
SchoolEnrollmentUpdateTempTeacherV2.init(
  {
    udiseCode: {
      type: DataTypes.STRING(11),
      primaryKey: true,
      field: 'udise_code',
    },
    totalTeachers: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'total_teachers',
    },
  },
  {
    sequelize,
    modelName: 'SchoolEnrollmentUpdateTempTeacherV2',
    tableName: 'school_enrollment_update_temp_teacher_v2',
    schema: 'enrollment',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
  },
);

class SchoolEnrollmentUpdateHistoryTeacherV2 extends Model {}
SchoolEnrollmentUpdateHistoryTeacherV2.init(
  {
    id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
      autoIncrement: true,
      field: 'id',
    },
    udiseCode: {
      type: DataTypes.STRING(11),
      allowNull: false,
      field: 'udise_code',
    },
    totalTeachers: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'total_teachers',
    },
  },
  {
    sequelize,
    modelName: 'SchoolEnrollmentUpdateHistoryTeacherV2',
    tableName: 'school_enrollment_update_history_teacher_v2',
    schema: 'enrollment',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
  },
);


module.exports = {
  TeacherAttendance,
  TeacherAttendanceV2,
  StudentAttendance,
  StudentAttendanceV2,
  School,
  SchoolEnrollmentUpdateTemp,
  SchoolEnrollmentUpdateHistory,
  SchoolEnrollment,
  SchoolEnrollmentTeacher,
  SchoolEnrollmentUpdateTempV2,
  SchoolEnrollmentUpdateHistoryV2,
  SchoolEnrollmentUpdateTempTeacherV2,
  SchoolEnrollmentUpdateHistoryTeacherV2,
};
