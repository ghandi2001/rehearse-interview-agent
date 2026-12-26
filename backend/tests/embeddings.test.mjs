import test from 'node:test'
import assert from 'node:assert/strict'
import { embed, estimate, dimensions, model } from '../src/embeddings.mjs'

test('budget is checked across all inputs before the first batch', () => {
  assert.equal(estimate(['سلام']).bytes, 8)
  assert.throws(() => estimate(Array(50).fill('a'.repeat(8000))), /budget/)
  assert.throws(() => estimate([' ']), /input/)
})
test('validate response, restore input order, fail closed without retries or private errors', async (t) => {
  const original = process.env.OPENAI_API_KEY
  t.after(() => {
    if (original === undefined) delete process.env.OPENAI_API_KEY
    else process.env.OPENAI_API_KEY = original
  })
  process.env.OPENAI_API_KEY = 'fixture'
  const data = [1, 0].map((index) => ({ index, embedding: Array(dimensions).fill(index + 1) }))
  const request = async (_, options) => {
    assert.deepEqual(JSON.parse(options.body).input, ['one', 'two'])
    return Response.json({ data, model, usage: { total_tokens: 2 } })
  }
  const result = await embed(['one', 'two'], request)
  assert.equal(result.vectors[0][0], 1)
  assert.equal(result.tokens, 2)
  data[0].embedding.pop()
  await assert.rejects(embed(['one', 'two'], request), /Invalid embedding response/)
  let calls = 0
  await assert.rejects(
    embed(['test'], async () => {
      calls++
      return Response.json(
        { error: { code: 'credit_balance_exhausted', message: 'private' } },
        { status: 429 },
      )
    }),
    { message: 'OpenAI HTTP 429 credit_balance_exhausted' },
  )
  assert.equal(calls, 1)
})

import { document, qdrant, questionsIndex } from '../src/qdrant.mjs'
test('stable point IDs and content fingerprints, no destructive collection changes', async () => {
  const a = document('q', 'one'),
    b = document('q', 'two')
  assert.equal(a.id, b.id)
  assert.notEqual(a.payload.fingerprint, b.payload.fingerprint)
  const methods = []
  const client = qdrant('http://fixture', 500, async (_, opts) => {
    methods.push(opts.method)
    return Response.json({
      result: { config: { params: { vectors: { size: 42, distance: 'Cosine' } } } },
    })
  })
  await assert.rejects(client.ensure(questionsIndex), /Incompatible/)
  assert.deepEqual(methods, ['GET'])
})

import { provider } from '../src/embeddingProvider.mjs'
import { indexQuestions } from '../src/indexQuestions.mjs'
test('dry runs, retries and repeated indexing only generate missing or stale vectors', async () => {
  const points = new Map()
  const client = {
    ensure: async () => true,
    read: async (_, ids) => ids.map((id) => points.get(id)).filter(Boolean),
    upsert: async (_, batch) => batch.forEach((p) => points.set(p.id, p)),
  }
  let calls = 0
  let revision = 'a'.repeat(64)
  const opts = {
    getRevision: provider.revision ? async () => revision : undefined,
    generate: async (input) => {
      calls++
      return {
        tokens: input.length,
        usd: 0,
        vectors: input.map(() => Array(provider.dimensions).fill(1)),
      }
    },
    log: () => {},
  }
  await indexQuestions(client, {
    ...opts,
    dry: true,
    getRevision: () => assert.fail('dry run must not contact a model'),
  })
  assert.equal(calls, 0)
  assert.equal((await indexQuestions(client, opts)).written, 716)
  assert.equal(points.size, 716)
  const first = calls
  assert.equal((await indexQuestions(client, opts)).tokens, 0)
  assert.equal(calls, first)
  const [point] = points.values()
  points.set(point.id, { ...point, payload: { fingerprint: 'stale' } })
  assert.equal((await indexQuestions(client, opts)).written, 1)
  if (provider.revision) {
    revision = 'b'.repeat(64)
    assert.equal((await indexQuestions(client, opts)).written, 716)
    assert.equal((await indexQuestions(client, opts)).written, 0)
  }
})

test('stop before writing a batch when the model changes during generation', async () => {
  let revision = 0
  const client = { ensure: async () => false, upsert: async () => assert.fail('unexpected write') }
  await assert.rejects(
    indexQuestions(client, {
      getRevision: async () => String(++revision),
      generate: async (input) => ({ vectors: input.map(() => Array(provider.dimensions).fill(1)) }),
      log: () => {},
    }),
    /changed during indexing/,
  )
})
test('collection creation matches the active provider and uses cosine distance', async () => {
  const calls = []
  const client = qdrant('http://fixture', 500, async (url, options) => {
    calls.push(options.method)
    if (options.method === 'GET') return new Response(null, { status: 404 })
    assert.deepEqual(JSON.parse(options.body), {
      vectors: { size: provider.dimensions, distance: 'Cosine' },
    })
    return Response.json({ result: true })
  })
  assert.equal(await client.ensure(questionsIndex, true), false)
  assert.equal(await client.ensure(questionsIndex), true)
  assert.deepEqual(calls, ['GET', 'GET', 'PUT'])
})

test('lost ownership prevents a write, and only unfinished batches resume', async () => {
  const points = new Map()
  const client = {
    ensure: async () => true,
    read: async (_, ids) => ids.map((id) => points.get(id)).filter(Boolean),
    upsert: async (_, batch) => batch.forEach((p) => points.set(p.id, p)),
  }
  const updates = []
  let generated = 0
  const options = {
    getRevision: async () => 'a'.repeat(64),
    generate: async (inputs) => {
      generated++
      return { vectors: inputs.map(() => Array(provider.dimensions).fill(1)), tokens: 0, usd: 0 }
    },
    log: () => {},
    progress: (counts) => updates.push(counts),
  }
  await assert.rejects(indexQuestions(client, {
    ...options,
    check: () => { if (generated === 2) throw Error('lost') },
  }), /lost/)
  assert.equal(points.size, 32)
  assert.deepEqual(updates.at(-1), { questionsWritten: 32, skillsWritten: 0, skipped: 0, batches: 1 })
  const resumed = await indexQuestions(client, options)
  assert.equal(resumed.written, 684)
  assert.deepEqual(updates.at(-1), { questionsWritten: 468, skillsWritten: 216, skipped: 32, batches: 22 })
  const repeat = await indexQuestions(client, { ...options, generate: () => assert.fail() })
  assert.equal(repeat.written, 0)
  assert.equal(repeat.skipped, 716)
  assert.equal(repeat.batches, 0)
  assert.ok(repeat.durationMs >= 0)
})
