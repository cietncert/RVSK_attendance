CREATE OR REPLACE PROCEDURE process_school_enrollment_updates_v2()
LANGUAGE plpgsql
AS $$
BEGIN
    -- Upsert student enrollment data (grade-level dimension-based)
    INSERT INTO enrollment.school_enrollment (
        udise_code,
        grade,
        dimension_type,
        dimension_value,
        student_count,
        created_at,
        updated_at
    )
    SELECT
        temp.udise_code,
        temp.grade,
        temp.dimension_type,
        temp.dimension_value,
        temp.student_count,
        temp.created_at,
        temp.updated_at
    FROM enrollment.school_enrollment_update_temp_v2 temp
    ON CONFLICT (
        udise_code,
        grade,
        dimension_type,
        dimension_value
    )
    DO UPDATE SET
        student_count = EXCLUDED.student_count,
        updated_at    = EXCLUDED.updated_at;

    -- Upsert teacher data (school-level)
    INSERT INTO enrollment.school_enrollment_teacher (
        udise_code,
        total_teachers,
        created_at,
        updated_at
    )
    SELECT
        temp.udise_code,
        temp.total_teachers,
        temp.created_at,
        temp.updated_at
    FROM enrollment.school_enrollment_update_temp_teacher_v2 temp
    ON CONFLICT (udise_code)
    DO UPDATE SET
        total_teachers = EXCLUDED.total_teachers,
        updated_at     = EXCLUDED.updated_at;

    WITH affected_udise AS (
        SELECT udise_code FROM enrollment.school_enrollment_update_temp_v2
        UNION
        SELECT udise_code FROM enrollment.school_enrollment_update_temp_teacher_v2
    ),
    student_totals AS (
        SELECT udise_code, SUM(student_count) AS total_students
        FROM enrollment.school_enrollment
        WHERE udise_code IN (SELECT udise_code FROM affected_udise)
          AND dimension_type = 'gender'
        GROUP BY udise_code
    ),
    teacher_totals AS (
        SELECT udise_code, total_teachers, updated_at
        FROM enrollment.school_enrollment_teacher
        WHERE udise_code IN (SELECT udise_code FROM affected_udise)
    )
    UPDATE rvsk_masters.school s
    SET
        total_students        = COALESCE(st.total_students, 0),
        total_teachers        = COALESCE(tt.total_teachers, 0),
        enrollment_updated_at = COALESCE(tt.updated_at, s.enrollment_updated_at)
    FROM affected_udise a
    LEFT JOIN student_totals st ON st.udise_code = a.udise_code
    LEFT JOIN teacher_totals tt ON tt.udise_code = a.udise_code
    WHERE s.udise_code = a.udise_code;

    -- Delete processed records from both temp tables
    DELETE FROM enrollment.school_enrollment_update_temp_v2;
    DELETE FROM enrollment.school_enrollment_update_temp_teacher_v2;

    RAISE NOTICE 'Processed school enrollment updates (students and teachers) successfully';
END;
$$;
