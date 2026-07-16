const {
  TeacherAttendance, TeacherAttendanceV2, StudentAttendance, StudentAttendanceV2, School, SchoolEnrollmentUpdateTemp, SchoolEnrollmentUpdateHistory, SchoolEnrollmentUpdateTempV2, SchoolEnrollmentUpdateHistoryV2, SchoolEnrollment, SchoolEnrollmentTeacher, SchoolEnrollmentUpdateTempTeacherV2, SchoolEnrollmentUpdateHistoryTeacherV2
} = require('../school/model');

(async function run() {
  // TeacherAttendance.sync({ alter: true });
  // TeacherAttendanceV2.sync({ alter: true });
  // StudentAttendance.sync({ alter: true });
  StudentAttendanceV2.sync({ alter: true });
  // School.sync({ alter: true });
  // SchoolEnrollmentUpdateTemp.sync({ alter: true });
  // SchoolEnrollmentUpdateHistory.sync({ alter: true });
  // SchoolEnrollmentUpdateTempV2.sync({ alter: true });
  // SchoolEnrollmentUpdateHistoryV2.sync({ alter: true });
  // SchoolEnrollment.sync({ alter: true });
  // SchoolEnrollmentTeacher.sync({ alter: true });
  // SchoolEnrollmentUpdateTempTeacherV2.sync({ alter: true });
  // SchoolEnrollmentUpdateHistoryTeacherV2.sync({ alter: true });
}());
