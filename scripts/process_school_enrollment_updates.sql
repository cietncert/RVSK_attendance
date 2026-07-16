CREATE OR REPLACE PROCEDURE process_school_enrollment_updates()
LANGUAGE plpgsql
AS $$
BEGIN
    UPDATE rvsk_masters.school
    SET total_students = temp.total_students,
        total_teachers = temp.total_teachers,
        enrollment_updated_at = temp.updated_at
    FROM enrollment.school_enrollment_update_temp AS temp
    WHERE school.udise_code = temp.udise_code;
    DELETE FROM enrollment.school_enrollment_update_temp;
END;
$$;