-- The worker selects its inputs from the curated bank. No request payloads.
CREATE TABLE background_jobs (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  kind text NOT NULL CHECK (kind = 'index_local_embeddings'),
  state text NOT NULL DEFAULT 'queued'
    CHECK (state IN ('queued','running','retry_wait','succeeded','failed')),
  attempts smallint NOT NULL DEFAULT 0 CHECK (attempts BETWEEN 0 AND 3),
  created_at timestamptz NOT NULL DEFAULT now(),
  available_at timestamptz NOT NULL DEFAULT now(),
  started_at timestamptz,
  finished_at timestamptz,
  error_code text CHECK (error_code IN (
    'interrupted','model_missing','model_changed','model_unavailable',
    'index_unavailable','incompatible_collection','invalid_output','index_failed'
  )),
  questions_written integer NOT NULL DEFAULT 0 CHECK (questions_written >= 0),
  skills_written integer NOT NULL DEFAULT 0 CHECK (skills_written >= 0),
  skipped integer NOT NULL DEFAULT 0 CHECK (skipped >= 0),
  batches integer NOT NULL DEFAULT 0 CHECK (batches >= 0),
  CHECK ((state IN ('succeeded','failed')) = (finished_at IS NOT NULL)),
  CHECK ((state IN ('failed','retry_wait')) = (error_code IS NOT NULL)),
  CHECK ((state = 'queued') = (attempts = 0)),
  CHECK ((attempts = 0) = (started_at IS NULL)),
  CHECK (state <> 'retry_wait' OR attempts < 3)
);

CREATE UNIQUE INDEX one_active_job_per_kind ON background_jobs(kind)
  WHERE state IN ('queued','running','retry_wait');
