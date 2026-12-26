import { test, before, after, beforeEach } from 'node:test'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { pool, connectPool } from '../src/database.mjs'
import { migrate } from '../src/migrate.mjs'
import { enqueue, status } from '../src/jobs.mjs'
import { revision } from '../src/ollama.mjs'

// Node's test runner isolates this file in its own process. Emulate the worker
// service even if the API container is configured for optional cloud features.
process.env.EMBEDDING_PROVIDER = 'ollama'
delete process.env.INTERVIEW_OPENAI_API_KEY
delete process.env.OPENAI_API_KEY
const { runOnce } = await import('../src/worker.mjs')
const { provider } = await import('../src/embeddingProvider.mjs')

const schema = 'worker_' + randomUUID().replaceAll('-', '')
const db = connectPool('-c search_path=' + schema)
before(async () => {
  await pool.query('CREATE SCHEMA ' + schema)
  await migrate(db)
})
beforeEach(async () => {
  await db.query('TRUNCATE background_jobs')
  await enqueue(db)
})
after(async () => {
  await db.end()
  await pool.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE')
  await pool.end()
})

function fixture() {
  const points = new Map()
  return {
    client: {
      ensure: async () => true,
      read: async (_, ids) => ids.map((id) => points.get(id)).filter(Boolean),
      upsert: async (_, batch) => {
        for (const point of batch) {
          assert.ok(!points.has(point.id))
          points.set(point.id, point)
        }
      },
    },
    getRevision: async () => 'a'.repeat(64),
    generate: async (inputs) => ({
      vectors: inputs.map(() => Array(provider.dimensions).fill(1)), tokens: 0, usd: 0,
    }),
  }
}

test('duplicate workers share one writer, then an unchanged job embeds nothing', async () => {
  const options = fixture()
  const started = Promise.withResolvers()
  const resume = Promise.withResolvers()
  const first = runOnce(db, {
    ...options,
    getRevision: async () => {
      started.resolve()
      await resume.promise
      return options.getRevision()
    },
  })
  await started.promise
  try {
    assert.equal(await runOnce(db, options), undefined)
    assert.equal((await enqueue(db)).state, 'running')
  } finally {
    resume.resolve()
  }
  const { id } = await first
  const [saved] = await status(db, id)
  assert.equal(saved.state, 'succeeded')
  assert.equal(saved.batches, 23)
  assert.equal(saved.questions_written, 500)
  assert.equal(saved.skills_written, 216)
  await enqueue(db)
  await runOnce(db, { ...options, generate: () => assert.fail() })
  const [repeat] = await status(db)
  assert.equal(repeat.state, 'succeeded')
  assert.equal(repeat.batches, 0)
  assert.equal(repeat.skipped, 716)
})

test('a broken database connection during generation stops writes and survives a restart', async () => {
  const options = fixture()
  let pid, batches = 0
  const interrupted = {
    query: (...args) => db.query(...args),
    connect: async () => {
      const client = await db.connect()
      pid = client.processID
      return client
    },
  }
  await assert.rejects(runOnce(interrupted, {
    ...options,
    generate: async (input) => {
      if (++batches === 2) await pool.query('SELECT pg_terminate_backend($1, 3000)', [pid])
      return options.generate(input)
    },
  }))
  const [partial] = await status(db)
  assert.equal(partial.state, 'running')
  assert.equal(partial.questions_written, 32)
  const fresh = connectPool('-c search_path=' + schema)
  try {
    assert.equal((await runOnce(fresh, options)).state, 'retry_wait')
    await fresh.query('UPDATE background_jobs SET available_at=now()')
    assert.equal((await runOnce(fresh, options)).state, 'succeeded')
    const [resumed] = await status(fresh)
    assert.equal(resumed.attempts, 2)
    assert.equal(resumed.skipped, 32)
    assert.equal(resumed.questions_written + resumed.skills_written, 684)
  } finally {
    await fresh.end()
  }
})

test('a missing model stops before Qdrant and never tries a pull', async () => {
  const urls = []
  const result = await runOnce(db, {
    client: { ensure: () => assert.fail() },
    getRevision: () => revision(async (url) => {
      urls.push(url)
      return Response.json({ models: [] })
    }),
  })
  assert.deepEqual(urls, ['http://ollama:11434/api/tags'])
  assert.equal(result.state, 'failed')
  assert.equal(result.error_code, 'model_missing')
})

test('an unavailable model exhausts exactly three attempts without exposing raw errors', async () => {
  for (let i = 1; i <= 3; i++) {
    const result = await runOnce(db, {
      getRevision: () => revision(async () => { throw Error('synthetic private details') }),
    })
    assert.equal(result.attempts, i)
    assert.equal(result.state, i === 3 ? 'failed' : 'retry_wait')
    assert.equal(result.error_code, 'model_unavailable')
    await db.query('UPDATE background_jobs SET available_at=now()')
  }
  assert.equal(await runOnce(db, fixture()), undefined)
  assert.doesNotMatch(JSON.stringify(await status(db)), /private details/)
})

test('shutdown during generation releases ownership and leaves the job retryable', async () => {
  const options = fixture()
  const stop = new AbortController()
  const result = await runOnce(db, {
    ...options,
    signal: stop.signal,
    generate: async (input) => {
      stop.abort()
      return options.generate(input)
    },
  })
  assert.equal(result.state, 'retry_wait')
  assert.equal(result.error_code, 'interrupted')
  assert.equal((await status(db))[0].batches, 0)
  await db.query('UPDATE background_jobs SET available_at=now()')
  assert.equal((await runOnce(db, options)).state, 'succeeded')
})
