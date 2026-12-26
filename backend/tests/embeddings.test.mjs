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
        { error: { code: 'insufficient_quota', message: 'private' } },
        { status: 429 },
      )
    }),
    { message: 'OpenAI HTTP 429 insufficient_quota' },
  )
  assert.equal(calls, 1)
})
