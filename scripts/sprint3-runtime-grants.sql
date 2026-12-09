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
-- Product reads are scoped by role and assignment in the application.
GRANT SELECT (full_name) ON TABLE users TO gradpath_runtime;
GRANT INSERT (full_name, university_email, role, account_status, updated_at)
    ON TABLE users TO gradpath_runtime;
GRANT INSERT (user_id, preferred_name, student_status) ON TABLE student_profiles TO gradpath_runtime;
GRANT SELECT, INSERT ON TABLE advisor_assignments TO gradpath_runtime;
GRANT SELECT ON TABLE course_skills, skills, course_prerequisites, program_courses,
    course_offerings, meeting_times TO gradpath_runtime;
GRANT SELECT, INSERT ON TABLE semester_plans TO gradpath_runtime;
GRANT SELECT, INSERT, DELETE ON TABLE planned_courses TO gradpath_runtime;
GRANT SELECT, INSERT, UPDATE ON TABLE profile_preferences TO gradpath_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE profile_goals TO gradpath_runtime;
GRANT SELECT, INSERT ON TABLE course_reviews TO gradpath_runtime;
GRANT UPDATE (rating, review_text, workload, difficulty, reading, testing, group_work, moderation_status, revision, updated_at)
    ON TABLE course_reviews TO gradpath_runtime;
GRANT USAGE ON SEQUENCE users_id_seq, semester_plans_plan_id_seq, profile_goals_goal_id_seq,
    course_reviews_review_id_seq TO gradpath_runtime;
COMMIT;
