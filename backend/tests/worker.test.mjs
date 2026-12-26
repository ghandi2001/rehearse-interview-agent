import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'

// Node's test runner isolates this file in its own process. Emulate the worker
// service even if the API container is configured for optional cloud features.
process.env.EMBEDDING_PROVIDER = 'ollama'
delete process.env.INTERVIEW_OPENAI_API_KEY
delete process.env.OPENAI_API_KEY
const { failure, worker } = await import('../src/worker.mjs')

test('worker refuses cloud providers and either credential before contacting services', () => {
  for (const config of [
    { EMBEDDING_PROVIDER: 'openai' },
    { OPENAI_API_KEY: 'fixture' },
    { INTERVIEW_OPENAI_API_KEY: 'fixture' },
  ]) {
    const run = spawnSync(process.execPath, ['src/worker.mjs'], {
      env: { EMBEDDING_PROVIDER: 'ollama', ...config }, encoding: 'utf8', timeout: 5000,
    })
    assert.equal(run.status, 1)
    assert.match(run.stderr, /worker_configuration/)
    assert.doesNotMatch(run.stderr, /fixture/)
  }
})

test('database outage does not claim work, log details or poll without backoff', async () => {
  const stop = new AbortController()
  const logs = [], delays = []
  let calls = 0
  const db = {
    query: async () => {
      calls++
      if (calls <= 5) throw Error('synthetic secret')
      return { rowCount: 0 }
    },
    connect: () => assert.fail(),
  }
  await worker(db, stop.signal, (item) => logs.push(item), async (ms) => {
    delays.push(ms)
    if (delays.length === 6) stop.abort()
  })
  assert.deepEqual(delays, [5000, 10000, 20000, 30000, 30000, 5000])
  assert.equal(logs.length, 5)
  assert.ok(logs.every((item) => item.error_code === 'database_unavailable'))
  assert.doesNotMatch(JSON.stringify(logs), /synthetic secret/)
})

test('failures are classified without persisting exception details', () => {
  for (const [message, code, retry] of [
    ['Ollama HTTP 503', 'model_unavailable', true],
    ['Ollama model changed during indexing.', 'model_changed', false],
    ['Invalid embedding batch', 'invalid_output', false],
    ['Incompatible collection synthetic', 'incompatible_collection', false],
    ['Qdrant HTTP 429', 'index_unavailable', true],
    ['fetch failed', 'index_unavailable', true],
    ['synthetic secret', 'index_failed', false],
  ]) assert.deepEqual(failure(Error(message)), [code, retry])
})
