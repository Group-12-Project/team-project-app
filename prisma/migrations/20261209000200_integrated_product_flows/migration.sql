ALTER TABLE course_reviews
  ADD COLUMN product_slot INTEGER CHECK (product_slot = 1),
  ADD COLUMN revision INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN submitted_for_review BOOLEAN NOT NULL DEFAULT true;

-- Retain every historical review; the latest one is the author's editable review.
WITH ranked AS (
  SELECT review_id, row_number() OVER (
    PARTITION BY student_user_id, course_id ORDER BY updated_at DESC, review_id DESC
  ) AS position FROM course_reviews
)
UPDATE course_reviews SET product_slot = 1
FROM ranked WHERE ranked.review_id = course_reviews.review_id AND ranked.position = 1;

ALTER TABLE course_reviews ADD CONSTRAINT uq_product_review UNIQUE (student_user_id, course_id, product_slot);

ALTER TABLE skills ADD COLUMN next_step TEXT, ADD COLUMN resource_url VARCHAR(500);

CREATE TABLE profile_goals (
  goal_id BIGSERIAL PRIMARY KEY,
  student_user_id BIGINT NOT NULL REFERENCES student_profiles(user_id) ON DELETE CASCADE,
  kind VARCHAR(20) NOT NULL CHECK (kind IN ('academic', 'specialization', 'career')),
  description VARCHAR(300) NOT NULL,
  is_primary BOOLEAN NOT NULL DEFAULT false
);
CREATE INDEX profile_goals_student_user_id_idx ON profile_goals(student_user_id);

CREATE UNIQUE INDEX uq_primary_profile_goal ON profile_goals(student_user_id, kind) WHERE is_primary;

INSERT INTO profile_goals (student_user_id, kind, description, is_primary)
SELECT user_id, goal.kind, goal.description, true FROM student_profiles
CROSS JOIN LATERAL (VALUES ('academic', academic_goal), ('specialization', specialization_goal)) AS goal(kind, description)
WHERE goal.description IS NOT NULL AND length(trim(goal.description)) > 0;
