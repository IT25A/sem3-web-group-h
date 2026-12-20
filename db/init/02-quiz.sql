-- Runs once on first start of an empty Postgres volume (docker-entrypoint-initdb.d, alphabetical order).
-- 01-better-auth.sql creates "user" first, the foreign keys below need it.
--
-- Versioning of questions and answers: an edit never changes a row in place.
-- The old row gets deprecated_at, a new row is inserted. An attempt sees the rows that were
-- valid at its started_at (created_at <= started_at and not deprecated before). Attempts last
-- 15 minutes at most, so deprecated rows without user answers are purged after 15 minutes.

CREATE TABLE quiz (
    quiz_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    quiz_name TEXT NOT NULL,
    description TEXT,
    user_id TEXT NOT NULL,
    is_public BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_quiz_user
        FOREIGN KEY (user_id)
        REFERENCES "user"(id)
        ON DELETE CASCADE
);

CREATE TABLE question (
    question_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    question_text TEXT NOT NULL,
    quiz_id INTEGER NOT NULL,
    position INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    deprecated_at TIMESTAMPTZ, -- NULL = current version

    CONSTRAINT fk_question_quiz
        FOREIGN KEY (quiz_id)
        REFERENCES quiz(quiz_id)
        ON DELETE CASCADE,

    CONSTRAINT check_question_position
        CHECK (position >= 0),

    CONSTRAINT check_question_deprecated
        CHECK (deprecated_at IS NULL OR deprecated_at >= created_at)
);

-- positions are unique among the current versions only
CREATE UNIQUE INDEX unique_question_position
    ON question(quiz_id, position) WHERE deprecated_at IS NULL;

CREATE TABLE answer (
    answer_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    answer_text TEXT NOT NULL,
    question_id INTEGER NOT NULL,
    is_right BOOLEAN NOT NULL DEFAULT FALSE,
    position INTEGER NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    deprecated_at TIMESTAMPTZ, -- NULL = current version

    CONSTRAINT fk_answer_question
        FOREIGN KEY (question_id)
        REFERENCES question(question_id)
        ON DELETE CASCADE,

    CONSTRAINT check_answer_position
        CHECK (position >= 0),

    CONSTRAINT check_answer_deprecated
        CHECK (deprecated_at IS NULL OR deprecated_at >= created_at),

    -- target of the composite foreign key in user_answer
    CONSTRAINT unique_answer_per_question
        UNIQUE (answer_id, question_id)
);

CREATE UNIQUE INDEX unique_answer_position
    ON answer(question_id, position) WHERE deprecated_at IS NULL;

CREATE TABLE user_attempt (
    user_attempt_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id TEXT NOT NULL,
    quiz_id INTEGER NOT NULL,
    score INTEGER NOT NULL DEFAULT 0,
    total_questions INTEGER NOT NULL,
    shuffle_seed INTEGER, -- NULL = answers in the created order
    is_shared BOOLEAN NOT NULL DEFAULT FALSE, -- result is on the leaderboard
    started_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp(),
    completed_at TIMESTAMPTZ, -- NULL = running, deleted 15 minutes after started_at

    CONSTRAINT fk_attempt_user
        FOREIGN KEY (user_id)
        REFERENCES "user"(id)
        ON DELETE CASCADE,

    CONSTRAINT fk_attempt_quiz
        FOREIGN KEY (quiz_id)
        REFERENCES quiz(quiz_id)
        ON DELETE CASCADE,

    CONSTRAINT check_score
        CHECK (score >= 0 AND score <= total_questions),

    CONSTRAINT check_total_questions
        CHECK (total_questions > 0),

    CONSTRAINT check_shared_only_when_completed
        CHECK (NOT is_shared OR completed_at IS NOT NULL)
);

CREATE TABLE user_answer (
    user_answer_id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_attempt_id INTEGER NOT NULL,
    question_id INTEGER NOT NULL,
    answer_id INTEGER NOT NULL,

    CONSTRAINT fk_user_answer_attempt
        FOREIGN KEY (user_attempt_id)
        REFERENCES user_attempt(user_attempt_id)
        ON DELETE CASCADE,

    -- answer_id must belong to question_id
    CONSTRAINT fk_user_answer_answer
        FOREIGN KEY (answer_id, question_id)
        REFERENCES answer(answer_id, question_id)
        ON DELETE CASCADE,

    CONSTRAINT unique_question_per_attempt
        UNIQUE (user_attempt_id, question_id)
);

-- unique constraints already index (user_attempt_id, question_id)
CREATE INDEX idx_quiz_user ON quiz(user_id);
CREATE INDEX idx_quiz_public ON quiz(is_public);
CREATE INDEX idx_attempt_user_quiz ON user_attempt(user_id, quiz_id);
CREATE INDEX idx_attempt_quiz ON user_attempt(quiz_id);
CREATE INDEX idx_attempt_running ON user_attempt(started_at) WHERE completed_at IS NULL;
CREATE INDEX idx_question_deprecated ON question(deprecated_at) WHERE deprecated_at IS NOT NULL;
CREATE INDEX idx_answer_deprecated ON answer(deprecated_at) WHERE deprecated_at IS NOT NULL;
CREATE INDEX idx_user_answer_answer ON user_answer(answer_id);
