CREATE TABLE student_sessions (
    token_hash CHAR(64) PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMPTZ(3) NOT NULL
);

CREATE INDEX student_sessions_user_id_idx ON student_sessions(user_id);

CREATE TABLE profile_change_events (
    id BIGSERIAL PRIMARY KEY,
    profile_user_id BIGINT NOT NULL REFERENCES student_profiles(user_id) ON DELETE CASCADE,
    actor_user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    changed_at TIMESTAMPTZ(3) NOT NULL DEFAULT clock_timestamp(),
    changed_fields TEXT[] NOT NULL,
    CHECK (cardinality(changed_fields) > 0)
);

CREATE INDEX profile_change_events_profile_user_id_id_idx ON profile_change_events(profile_user_id, id);
