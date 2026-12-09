-- Apply after the Sprint 3 runtime grants using the owner login.
BEGIN;
GRANT SELECT (full_name), UPDATE (full_name, updated_at), INSERT (full_name, university_email, role, account_status, updated_at)
    ON users TO gradpath_runtime;
GRANT INSERT (user_id, preferred_name, student_status), UPDATE (student_status)
    ON student_profiles TO gradpath_runtime;
GRANT SELECT, INSERT ON advisor_assignments TO gradpath_runtime;
GRANT SELECT ON semester_plans, planned_courses, course_offerings, meeting_times,
    program_courses, course_prerequisites, course_skills, skills, career_opportunities,
    profile_preferences, weekly_time_preferences, course_reviews TO gradpath_runtime;
GRANT INSERT, DELETE ON semester_plans, planned_courses, weekly_time_preferences TO gradpath_runtime;
GRANT UPDATE (plan_name, updated_at) ON semester_plans TO gradpath_runtime;
GRANT INSERT ON profile_preferences, course_reviews TO gradpath_runtime;
GRANT UPDATE (preferred_start_time, preferred_end_time, schedule_notes, work_status)
    ON profile_preferences TO gradpath_runtime;
GRANT UPDATE (rating, review_text, moderation_status, updated_at, workload_rating,
    difficulty_rating, reading_rating, testing_rating, group_work_rating, revision, submitted_for_review)
    ON course_reviews TO gradpath_runtime;
GRANT SELECT, INSERT, UPDATE, DELETE ON profile_goals TO gradpath_runtime;
GRANT USAGE ON SEQUENCE profile_goals_goal_id_seq TO gradpath_runtime;
REVOKE UPDATE (academic_goal, specialization_goal) ON student_profiles FROM gradpath_runtime;
GRANT USAGE ON SEQUENCE semester_plans_plan_id_seq, weekly_time_preferences_time_preference_id_seq,
    course_reviews_review_id_seq TO gradpath_runtime;
GRANT USAGE ON SEQUENCE users_id_seq TO gradpath_runtime;
COMMIT;
