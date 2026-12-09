ALTER TABLE course_reviews
    ADD COLUMN workload_rating INTEGER CHECK (workload_rating BETWEEN 1 AND 5),
    ADD COLUMN difficulty_rating INTEGER CHECK (difficulty_rating BETWEEN 1 AND 5),
    ADD COLUMN reading_rating INTEGER CHECK (reading_rating BETWEEN 1 AND 5),
    ADD COLUMN testing_rating INTEGER CHECK (testing_rating BETWEEN 1 AND 5),
    ADD COLUMN group_work_rating INTEGER CHECK (group_work_rating BETWEEN 1 AND 5);

ALTER TABLE student_profiles
    ADD COLUMN academic_goal VARCHAR(300),
    ADD COLUMN specialization_goal VARCHAR(300);

ALTER TABLE skills
    ADD COLUMN description TEXT,
    ADD COLUMN category VARCHAR(120);

ALTER TABLE career_opportunities ADD COLUMN resource_url VARCHAR(2048);
