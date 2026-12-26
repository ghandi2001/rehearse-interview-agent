import { test, before, after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { pool, connectPool } from '../src/database.mjs'
import { migrate } from '../src/migrate.mjs'
import { enqueue, claim, progress, succeed, fail, status, recover } from '../src/jobs.mjs'
import { command } from '../src/jobsCli.mjs'

const schema = 'jobs_' + randomUUID().replaceAll('-', '')
const db = connectPool('-c search_path=' + schema)
before(async () => {
  await pool.query('CREATE SCHEMA ' + schema)
  await migrate(db)
})
beforeEach(() => db.query('TRUNCATE background_jobs'))
after(async () => {
  await db.end()
  await pool.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE')
  await pool.end()
})

test('concurrent enqueue and claim are atomic, and terminal jobs permit fresh runs', async () => {
  const jobs = await Promise.all(Array.from({ length: 20 }, () => command(db, ['enqueue'])))
  assert.equal(new Set(jobs.map((j) => j.id)).size, 1)
  const claimed = (await Promise.all([claim(db), claim(db)])).filter(Boolean)
  assert.equal(claimed.length, 1)
  const [job] = claimed
  assert.equal((await enqueue(db)).id, job.id)
  await progress(db, job, { questionsWritten: 2, skillsWritten: 3, skipped: 711, batches: 2 })
  await succeed(db, job)
  await assert.rejects(succeed(db, job), /Inactive/)
  const [saved] = await command(db, ['status'])
  assert.equal(saved.state, 'succeeded')
  assert.equal(saved.skills_written, 3)
  assert.equal(saved.questions_written, 2)
  assert.ok(saved.finished_at && Number(saved.duration_ms) >= 0)
  assert.notEqual((await enqueue(db)).id, job.id)
})

test('abandoned attempts wait 10 then 30 seconds, never exceed three and reject stale completion', async () => {
  const { id } = await enqueue(db)
  let previous
  for (const seconds of [10, 30, 0]) {
    const job = await claim(db)
    if (previous) await assert.rejects(succeed(db, previous), /Inactive/)
    previous = job
    const result = await recover(db)
    assert.equal(result.error_code, 'interrupted')
    assert.equal(await claim(db), undefined)
    if (!seconds) break
    assert.equal((await enqueue(db)).id, id)
    const { rows } = await db.query('SELECT round(extract(epoch FROM available_at-now()))::int AS wait FROM background_jobs')
    assert.equal(rows[0].wait, seconds)
    await db.query('UPDATE background_jobs SET available_at=now()')
  }
  const [job] = await status(db, id)
  assert.equal(job.state, 'failed')
  assert.equal(job.attempts, 3)
  assert.equal(await recover(db), undefined)
})

test('no arbitrary parameters, job types or error messages', async () => {
  for (const args of [[], ['enqueue', 'synthetic'], ['status', 'text'], ['openai']])
    await assert.rejects(command(db, args), /Invalid/)
  await assert.rejects(db.query("INSERT INTO background_jobs(kind) VALUES ('openai')"))
  await enqueue(db)
  const job = await claim(db)
  await assert.rejects(fail(db, job, 'synthetic private text', false))
  assert.equal((await fail(db, job, 'model_missing', false)).state, 'failed')
  assert.equal((await status(db))[0].attempts, 1)
})
