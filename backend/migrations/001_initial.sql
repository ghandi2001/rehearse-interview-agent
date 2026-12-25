CREATE TABLE roles (
  id text PRIMARY KEY,
  fa text NOT NULL,
  en text NOT NULL,
  aliases text[] NOT NULL,
  skills text[] NOT NULL,
  position integer NOT NULL
);

CREATE TABLE skills (name text PRIMARY KEY);
CREATE TABLE question_sources (
  dataset text PRIMARY KEY,
  metadata jsonb NOT NULL
);

CREATE TABLE questions (
  id text PRIMARY KEY,
  role text NOT NULL REFERENCES roles(id),
  level text NOT NULL CHECK (level IN ('junior','mid','senior')),
  category text NOT NULL,
  question_fa text NOT NULL,
  question_en text NOT NULL,
  expected_concepts text[] NOT NULL CHECK (cardinality(expected_concepts) = 2),
  reference_answer_fa text NOT NULL,
  follow_ups text[] NOT NULL CHECK (cardinality(follow_ups) = 3),
  hint_fa text NOT NULL,
  dataset text NOT NULL REFERENCES question_sources(dataset),
  provenance jsonb NOT NULL,
  reported_frequency text,
  position integer NOT NULL
);
CREATE INDEX questions_by_role ON questions(role,level,position);

CREATE TABLE question_skills (
  question_id text NOT NULL REFERENCES questions(id),
  skill text NOT NULL REFERENCES skills(name),
  position integer NOT NULL,
  PRIMARY KEY(question_id,skill)
);
CREATE INDEX questions_by_skill ON question_skills(skill,question_id);

CREATE TABLE interviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  token_hash bytea NOT NULL,
  mode text NOT NULL CHECK (mode IN ('technical','practice')),
  role text REFERENCES roles(id),
  level text CHECK (level IN ('junior','mid','senior')),
  length smallint NOT NULL CHECK (length IN (4,6,8)),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  CHECK ((mode = 'technical' AND role IS NOT NULL AND level IS NOT NULL)
      OR (mode = 'practice' AND role IS NULL AND level IS NULL))
);

-- No transcript or document columns. A follow-up shares its opening's question ID.
CREATE TABLE answers (
  interview_id uuid NOT NULL REFERENCES interviews(id) ON DELETE CASCADE,
  turn smallint NOT NULL CHECK (turn BETWEEN 1 AND 8),
  question_id text REFERENCES questions(id),
  follow_up boolean NOT NULL,
  skipped boolean NOT NULL,
  PRIMARY KEY(interview_id,turn)
);
CREATE UNIQUE INDEX unique_openings ON answers(interview_id,question_id) WHERE NOT follow_up;
CREATE INDEX question_usage ON answers(question_id) WHERE NOT follow_up;

CREATE TABLE evaluations (
  interview_id uuid NOT NULL,
  turn smallint NOT NULL,
  matched boolean[] NOT NULL CHECK (cardinality(matched) = 2),
  PRIMARY KEY(interview_id,turn),
  FOREIGN KEY(interview_id,turn) REFERENCES answers(interview_id,turn) ON DELETE CASCADE
);

CREATE TABLE evaluation_runs (
  suite text NOT NULL,
  revision text NOT NULL,
  cases integer NOT NULL CHECK (cases > 0),
  passed integer NOT NULL CHECK (passed BETWEEN 0 AND cases),
  recorded_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(suite,revision)
);
