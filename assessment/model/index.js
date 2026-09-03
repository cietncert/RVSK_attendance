/* eslint-disable max-classes-per-file */
const { Model, DataTypes } = require('sequelize');
const sequelize = require('../../utils/sequelize');

class AssessmentTypeMaster extends Model {}
AssessmentTypeMaster.init(
  {
    assessmentType: {
      type: DataTypes.STRING,
      allowNull: false,
      primaryKey: true,
      field: 'assessment_type',
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'is_active',
    },
    allowedGrades: {
      type: DataTypes.JSON,
      allowNull: true,
      field: 'allowed_grades',
    },
    isBenchmarkAllowed: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
      field: 'is_benchmark_allowed',
    },
  },
  {
    sequelize,
    modelName: 'AssessmentTypeMaster',
    tableName: 'assessment_type_master',
    schema: 'rvsk_masters',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
  },
);

class AssessmentSession extends Model {}
AssessmentSession.init(
  {
    assessmentId: {
      type: DataTypes.STRING,
      allowNull: false,
      primaryKey: true,
      field: 'assessment_id',
    },
    assessmentType: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'assessment_type',
    },
    assessmentName: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'assessment_name',
    },
    academicYear: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'academic_year',
    },
    startDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      field: 'start_date',
    },
    endDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      field: 'end_date',
    },
    percentageBenchmark: {
      type: DataTypes.JSON,
      allowNull: true,
      field: 'percentage_benchmark',
    },
    status: {
      type: DataTypes.ENUM('in_progress', 'closed'),
      allowNull: false,
      defaultValue: 'in_progress',
      field: 'status',
    },
    stateId: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'state_id',
    },
    applicableMediumCodes: {
      type: DataTypes.JSON,
      allowNull: false,
      field: 'applicable_medium_codes',
    },
  },
  {
    sequelize,
    modelName: 'AssessmentSession',
    tableName: 'assessment_session',
    schema: 'assessment',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
    indexes: [
      {
        fields: ['assessment_type', 'academic_year', 'status', 'state_id'],
      },
      {
        fields: ['assessment_type', 'status', 'state_id'],
      },
    ],
  },
);

class MediumMaster extends Model {}
MediumMaster.init(
  {
    mediumCode: {
      type: DataTypes.STRING,
      allowNull: false,
      primaryKey: true,
      field: 'medium_code',
    },
    mediumName: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'medium_name',
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'is_active',
    },
  },
  {
    sequelize,
    modelName: 'MediumMaster',
    tableName: 'medium_master',
    schema: 'rvsk_masters',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
  },
);

class SubjectMaster extends Model {}
SubjectMaster.init(
  {
    subjectCode: {
      type: DataTypes.STRING,
      allowNull: false,
      primaryKey: true,
      field: 'subject_code',
    },
    subjectName: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'subject_name',
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'is_active',
    },
  },
  {
    sequelize,
    modelName: 'SubjectMaster',
    tableName: 'subject_master',
    schema: 'rvsk_masters',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
  },
);

class AssessmentSubjectData extends Model {}
AssessmentSubjectData.init(
  {
    id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
      autoIncrement: true,
      field: 'id',
    },
    assessmentId: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'assessment_id',
    },
    schoolUdiseCode: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'school_udise_code',
    },
    grade: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'grade',
    },
    gender: {
      type: DataTypes.STRING(2),
      allowNull: false,
      field: 'gender',
    },
    subjectCode: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'subject_code',
    },
    medium: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'medium',
    },
    assessmentType: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'assessment_type',
    },
    countStudentsAssessedSubject: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'count_students_assessed_subject',
    },
    avgPercent: {
      type: DataTypes.FLOAT,
      allowNull: false,
      field: 'avg_percent',
    },
    studentAchievingBenchmarkCount: {
      type: DataTypes.JSON,
      allowNull: true,
      field: 'student_achieving_benchmark_count',
    },
    countAbsentStudents: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'count_absent_students',
    },
  },
  {
    sequelize,
    modelName: 'AssessmentSubjectData',
    tableName: 'assessment_subject_data',
    schema: 'assessment',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ['school_udise_code', 'grade', 'gender', 'subject_code', 'medium', 'assessment_id'],
        name: 'unique_school_grade_gender_subject_medium_assessment',
      },
    ],
  },
);

class AssessmentLoData extends Model {}
AssessmentLoData.init(
  {
    id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
      autoIncrement: true,
      field: 'id',
    },
    assessmentId: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'assessment_id',
    },
    schoolUdiseCode: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'school_udise_code',
    },
    grade: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'grade',
    },
    gender: {
      type: DataTypes.STRING(2),
      allowNull: false,
      field: 'gender',
    },
    subjectCode: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'subject_code',
    },
    medium: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'medium',
    },
    loId: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'lo_id',
    },
    loDescription: {
      type: DataTypes.STRING(1000),
      allowNull: false,
      field: 'lo_description',
    },
    assessmentType: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'assessment_type',
    },
    avgPercent: {
      type: DataTypes.FLOAT,
      allowNull: false,
      field: 'avg_percent',
    },
    studentAchievingBenchmarkCount: {
      type: DataTypes.JSON,
      allowNull: true,
      field: 'student_achieving_benchmark_count',
    },
  },
  {
    sequelize,
    modelName: 'AssessmentLoData',
    tableName: 'assessment_lo_data',
    schema: 'assessment',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
    indexes: [
      {
        unique: true,
        fields: ['school_udise_code', 'grade', 'gender', 'subject_code', 'lo_description', 'medium', 'assessment_id'],
        name: 'unique_school_grade_gender_subject_lo_medium_assessment',
      },
    ],
  },
);

class AssessmentSubjectDataHistory extends Model {}
AssessmentSubjectDataHistory.init(
  {
    id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
      autoIncrement: true,
      field: 'id',
    },
    assessmentId: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'assessment_id',
    },
    schoolUdiseCode: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'school_udise_code',
    },
    grade: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'grade',
    },
    gender: {
      type: DataTypes.STRING(2),
      allowNull: false,
      field: 'gender',
    },
    subjectCode: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'subject_code',
    },
    medium: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'medium',
    },
    assessmentType: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'assessment_type',
    },
    countStudentsAssessedSubject: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'count_students_assessed_subject',
    },
    avgPercent: {
      type: DataTypes.FLOAT,
      allowNull: false,
      field: 'avg_percent',
    },
    studentAchievingBenchmarkCount: {
      type: DataTypes.JSON,
      allowNull: true,
      field: 'student_achieving_benchmark_count',
    },
    countAbsentStudents: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'count_absent_students',
    },
  },
  {
    sequelize,
    modelName: 'AssessmentSubjectDataHistory',
    tableName: 'assessment_subject_data_history',
    schema: 'assessment',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
  },
);

class AssessmentLoDataHistory extends Model {}
AssessmentLoDataHistory.init(
  {
    id: {
      type: DataTypes.INTEGER,
      allowNull: false,
      primaryKey: true,
      autoIncrement: true,
      field: 'id',
    },
    assessmentId: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'assessment_id',
    },
    schoolUdiseCode: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'school_udise_code',
    },
    grade: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'grade',
    },
    gender: {
      type: DataTypes.STRING(2),
      allowNull: false,
      field: 'gender',
    },
    subjectCode: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'subject_code',
    },
    medium: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'medium',
    },
    loId: {
      type: DataTypes.STRING,
      allowNull: true,
      field: 'lo_id',
    },
    loDescription: {
      type: DataTypes.STRING(1000),
      allowNull: false,
      field: 'lo_description',
    },
    assessmentType: {
      type: DataTypes.STRING,
      allowNull: false,
      field: 'assessment_type',
    },
    avgPercent: {
      type: DataTypes.FLOAT,
      allowNull: false,
      field: 'avg_percent',
    },
    studentAchievingBenchmarkCount: {
      type: DataTypes.JSON,
      allowNull: true,
      field: 'student_achieving_benchmark_count',
    },
  },
  {
    sequelize,
    modelName: 'AssessmentLoDataHistory',
    tableName: 'assessment_lo_data_history',
    schema: 'assessment',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
  },
);

class StateAcademicYearMaster extends Model {}
StateAcademicYearMaster.init(
  {
    stateId: {
      type: DataTypes.STRING,
      allowNull: false,
      primaryKey: true,
      field: 'state_id',
    },
    academicYear: {
      type: DataTypes.STRING,
      allowNull: false,
      primaryKey: true,
      field: 'academic_year',
    },
    startDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      field: 'start_date',
    },
    endDate: {
      type: DataTypes.DATEONLY,
      allowNull: false,
      field: 'end_date',
    },
  },
  {
    sequelize,
    modelName: 'StateAcademicYearMaster',
    tableName: 'state_academic_year_master',
    schema: 'rvsk_masters',
    freezeTableName: true,
    underscored: true,
    timestamps: true,
    indexes: [
      {
        fields: ['state_id', 'start_date', 'end_date'],
        name: 'idx_state_academic_year_dates',
      },
    ],
  },
);

module.exports = {
  AssessmentTypeMaster,
  AssessmentSession,
  MediumMaster,
  SubjectMaster,
  AssessmentSubjectData,
  AssessmentLoData,
  AssessmentSubjectDataHistory,
  AssessmentLoDataHistory,
  StateAcademicYearMaster,
};
