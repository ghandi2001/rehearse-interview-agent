export async function enqueue(db) {
  // Return the same id even when other submissions are still committing.
  const { rows } = await db.query(`
    INSERT INTO background_jobs(kind) VALUES ('index_local_embeddings')
    ON CONFLICT (kind) WHERE state IN ('queued','running','retry_wait')
    DO UPDATE SET kind = excluded.kind RETURNING id,state`)
  return rows[0]
}

export async function status(db, id = null) {
  const { rows } = await db.query(`
    SELECT *, round(extract(epoch FROM (coalesce(finished_at,now()) - started_at))*1000)::bigint
      AS duration_ms
    FROM background_jobs WHERE $1::bigint IS NULL OR id=$1
    ORDER BY id DESC LIMIT 20`, [id])
  return rows
}

// Claim and recover only on the connection holding the local index lock.
export async function claim(client) {
  const { rows } = await client.query(`
    UPDATE background_jobs SET state='running', attempts=attempts+1, started_at=now(),
      error_code=NULL, questions_written=0, skills_written=0, skipped=0, batches=0
    WHERE kind='index_local_embeddings' AND state IN ('queued','retry_wait')
      AND available_at <= now() RETURNING id,attempts`)
  return rows[0]
}

async function updateAttempt(client, job, changes, values) {
  const { rows } = await client.query(`
    UPDATE background_jobs SET ${changes}
    WHERE id=$1 AND attempts=$2 AND state='running'
    RETURNING id,state,attempts,error_code`, [job.id, job.attempts, ...values])
  if (!rows.length) throw Error('Inactive job attempt')
  return rows[0]
}

export function progress(client, job, { questionsWritten, skillsWritten, skipped, batches }) {
  return updateAttempt(client, job,
    'questions_written=$3, skills_written=$4, skipped=$5, batches=$6',
    [questionsWritten, skillsWritten, skipped, batches])
}

export function succeed(client, job) {
  return updateAttempt(client, job, "state='succeeded', finished_at=now()", [])
}

export function fail(client, job, code, retryable) {
  if (!retryable || job.attempts >= 3)
    return updateAttempt(client, job, "state='failed', finished_at=now(), error_code=$3", [code])
  return updateAttempt(client, job, `state='retry_wait', error_code=$3,
    available_at=now()+CASE attempts WHEN 1 THEN interval '10 seconds' ELSE interval '30 seconds' END`,
    [code])
}

export async function recover(client) {
  const { rows } = await client.query(`
    SELECT id,attempts FROM background_jobs
    WHERE kind='index_local_embeddings' AND state='running'`)
  if (rows.length) return fail(client, rows[0], 'interrupted', true)
}
