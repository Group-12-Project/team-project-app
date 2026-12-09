ALTER TABLE course_reviews
  ADD COLUMN workload INTEGER CHECK (workload BETWEEN 1 AND 5),
  ADD COLUMN difficulty INTEGER CHECK (difficulty BETWEEN 1 AND 5),
  ADD COLUMN reading INTEGER CHECK (reading BETWEEN 1 AND 5),
  ADD COLUMN testing INTEGER CHECK (testing BETWEEN 1 AND 5),
  ADD COLUMN group_work INTEGER CHECK (group_work BETWEEN 1 AND 5),
  ADD COLUMN product_slot INTEGER CHECK (product_slot = 1),
  ADD COLUMN revision INTEGER NOT NULL DEFAULT 0;

-- Preserve every existing review. The most recent review becomes the editable one.
WITH ranked AS (
  SELECT review_id, row_number() OVER (
    PARTITION BY student_user_id, course_id ORDER BY updated_at DESC, review_id DESC
  ) AS position FROM course_reviews
)
UPDATE course_reviews SET product_slot = 1
FROM ranked WHERE ranked.review_id = course_reviews.review_id AND ranked.position = 1;

ALTER TABLE course_reviews ADD CONSTRAINT uq_product_review UNIQUE (student_user_id, course_id, product_slot);

ALTER TABLE skills
  ADD COLUMN category VARCHAR(80),
  ADD COLUMN description TEXT,
  ADD COLUMN next_step TEXT,
  ADD COLUMN resource_url VARCHAR(500);

CREATE TABLE profile_goals (
  goal_id BIGSERIAL PRIMARY KEY,
  student_user_id BIGINT NOT NULL REFERENCES student_profiles(user_id) ON DELETE CASCADE,
  kind VARCHAR(20) NOT NULL CHECK (kind IN ('academic', 'specialization', 'career')),
  description VARCHAR(250) NOT NULL
);
CREATE INDEX profile_goals_student_user_id_idx ON profile_goals(student_user_id);
