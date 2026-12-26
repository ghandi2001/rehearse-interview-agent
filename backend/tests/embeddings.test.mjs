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

import { indexQuestions } from '../src/indexQuestions.mjs'
test('dry runs, retries and repeated indexing only generate missing or stale vectors', async () => {
  const points = new Map()
  const client = {
    ensure: async () => true,
    read: async (_, ids) => ids.map((id) => points.get(id)).filter(Boolean),
    upsert: async (_, batch) => batch.forEach((p) => points.set(p.id, p)),
  }
  let calls = 0
  const opts = {
    generate: async (input) => {
      calls++
      return { tokens: input.length, usd: 0, vectors: input.map(() => [1]) }
    },
    log: () => {},
  }
  await indexQuestions(client, { ...opts, dry: true })
  assert.equal(calls, 0)
  assert.equal((await indexQuestions(client, opts)).written, 716)
  assert.equal(points.size, 716)
  const first = calls
  assert.equal((await indexQuestions(client, opts)).tokens, 0)
  assert.equal(calls, first)
  const [point] = points.values()
  points.set(point.id, { ...point, payload: { fingerprint: 'stale' } })
  assert.equal((await indexQuestions(client, opts)).written, 1)
})
