-- Apply as the schema owner after migrations. The login role must already exist
-- and have no administrative attributes, memberships, or existing object grants.
BEGIN;
GRANT USAGE ON SCHEMA public TO gradpath_runtime;
GRANT SELECT (id, university_email, password_hash, role, account_status)
    ON TABLE users TO gradpath_runtime;
GRANT SELECT ON TABLE student_profiles, programs, concentrations, course_history,
    courses, terms, profile_interests TO gradpath_runtime;
GRANT UPDATE (preferred_name, career_goal) ON TABLE student_profiles TO gradpath_runtime;
GRANT INSERT, DELETE ON TABLE profile_interests TO gradpath_runtime;
GRANT SELECT, INSERT, DELETE ON TABLE student_sessions TO gradpath_runtime;
GRANT SELECT, INSERT ON TABLE profile_change_events TO gradpath_runtime;
GRANT USAGE ON SEQUENCE profile_interests_interest_id_seq,
    profile_change_events_id_seq TO gradpath_runtime;
COMMIT;
