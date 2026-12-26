import test from 'node:test'
import assert from 'node:assert/strict'
import { generate, configured } from '../src/openaiInterviewer.mjs'

const env = { INTERVIEW_PROVIDER: 'openai', INTERVIEW_OPENAI_API_KEY: 'synthetic' }
const input = { mode: 'practice', intent: 'gap' }
const reply = { follow_up: 'برای یادگیری از کجا شروع می‌کنید؟', feedback: 'یک تمرین انتخاب کنید.' }
const complete = {
  status: 'completed', usage: { input_tokens: 1000, output_tokens: 200 },
  output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify(reply) }] }],
}
test('fixed Responses API request has strict output, bounded tokens and no history', async () => {
  const result = await generate(input, async (url, options) => {
    assert.equal(url, 'https://api.openai.com/v1/responses')
    assert.equal(options.headers.Authorization, 'Bearer synthetic')
    assert.equal(options.redirect, 'error')
    const body = JSON.parse(options.body)
    assert.deepEqual(Object.keys(body).sort(),
      ['input','instructions','max_output_tokens','model','reasoning','store','text'])
    assert.deepEqual(JSON.parse(body.input), { language: 'fa', ...input, task: 'follow_up_and_feedback' })
    assert.equal(body.store, false)
    assert.equal(body.model, 'gpt-5.4-mini')
    assert.equal(body.max_output_tokens, 200)
    assert.equal(body.text.format.strict, true)
    assert.equal(body.text.format.schema.additionalProperties, false)
    return Response.json(complete)
  }, { ...env, INTERVIEW_MAX_OUTPUT_TOKENS: '500' })
  assert.deepEqual(result, { reply, usage: { input: 1000, output: 200, usd: 0.00165 } })
})
test('no automatic activation or fallback to the embedding key', async () => {
  assert.equal(configured({ OPENAI_API_KEY: 'example', INTERVIEW_PROVIDER: 'openai' }), false)
  assert.equal(configured({ ...env, INTERVIEW_MODEL: 'other' }), false)
  await assert.rejects(generate(input, null, {}), /disabled/)
})
test('refusals, malformed content, HTTP errors and timeouts fail closed', async () => {
  for (const data of [{}, { ...complete, status: 'incomplete' },
    { ...complete, output: [{ type: 'message', content: [{ type: 'refusal' }] }] },
    { ...complete, output: [{ type: 'message', content: [{ type: 'output_text', text: '{' }] }] }])
    await assert.rejects(generate(input, async () => Response.json(data), env))
  await assert.rejects(generate(input, async () => new Response('secret', { status: 429 }), env), /HTTP 429/)
  await assert.rejects(generate(input, async (_, { signal }) => {
    await new Promise(resolve => setTimeout(resolve, 15))
    signal.throwIfAborted()
  }, { ...env, INTERVIEW_TIMEOUT_MS: '1' }), { name: 'TimeoutError' })
})
