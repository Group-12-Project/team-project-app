-- Apply after the Sprint 3 runtime grants using the owner login.
BEGIN;
GRANT SELECT (full_name), INSERT (full_name, university_email, role, account_status, updated_at)
    ON users TO gradpath_runtime;
GRANT INSERT (user_id, preferred_name, student_status), UPDATE (student_status)
    ON student_profiles TO gradpath_runtime;
GRANT SELECT, INSERT ON advisor_assignments TO gradpath_runtime;
GRANT SELECT ON semester_plans, planned_courses, course_offerings TO gradpath_runtime;
GRANT USAGE ON SEQUENCE users_id_seq TO gradpath_runtime;
COMMIT;
