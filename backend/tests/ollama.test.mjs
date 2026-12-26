import assert from 'node:assert/strict'
import test from 'node:test'
import { embed, revision, dimensions, estimate, model } from '../src/ollama.mjs'
import { selectProvider } from '../src/embeddingProvider.mjs'

test('Ollama is the default, with separate collections and no implicit provider switch', () => {
  const local = selectProvider(),
    cloud = selectProvider('openai')
  assert.equal(local.name, 'ollama')
  assert.equal(local.dimensions, 1024)
  assert.equal(cloud.dimensions, 3072)
  assert.equal(cloud.questionsIndex, 'rehearse_questions_v1')
  assert.equal(cloud.skillsIndex, 'rehearse_skills_v1')
  assert.notEqual(local.questionsIndex, cloud.questionsIndex)
  assert.notEqual(local.skillsIndex, cloud.skillsIndex)
  assert.throws(() => selectProvider('unknown'), /EMBEDDING_PROVIDER/)
})
test('only use the private Ollama endpoint and preserve input order', async () => {
  const input = ['طراحی سیستم', 'React.memo']
  assert.equal(estimate(input).maxUsd, 0)
  const embeddings = [1, 2].map((n) => Array(dimensions).fill(n))
  const result = await embed(input, async (url, options) => {
    assert.equal(url, 'http://ollama:11434/api/embed')
    assert.equal(options.method, 'POST')
    assert.deepEqual(options.headers, { 'Content-Type': 'application/json' })
    assert.equal(options.redirect, 'error')
    assert.deepEqual(JSON.parse(options.body), { model: 'bge-m3', input, truncate: false })
    return Response.json({ model: 'bge-m3:latest', embeddings, prompt_eval_count: 7 })
  })
  assert.deepEqual(result, { vectors: embeddings, tokens: 7, usd: 0 })
})
test('detect missing models and identify the installed digest without pulling anything', async () => {
  const digest = 'a'.repeat(64)
  const request = async (url, options) => {
    assert.equal(url, 'http://ollama:11434/api/tags')
    assert.equal(options.method, 'GET')
    return Response.json({ models: [{ name: 'bge-m3:latest', digest }] })
  }
  assert.equal(await revision(request), digest)
  await assert.rejects(
    revision(async () => Response.json({ models: [{ name: 'other' }] })),
    /model bge-m3 is missing/,
  )
  await assert.rejects(
    embed(['test'], async () => new Response(null, { status: 404 })),
    /model bge-m3 is missing/,
  )
  await assert.rejects(
    revision(async () => {
      throw Error('private')
    }),
    /Ollama is unavailable/,
  )
})
test('reject invalid Ollama responses before writing any vectors', async () => {
  for (const embeddings of [
    [],
    [[1]],
    [Array(3072).fill(1)],
    [Array(dimensions).fill(0)],
    [Array(dimensions).fill(null)],
  ]) {
    await assert.rejects(
      embed(['test'], async () => Response.json({ model, embeddings })),
      /Invalid Ollama embeddings/,
    )
  }
  await assert.rejects(
    embed(['test'], async () => Response.json({ error: 'private' }, { status: 500 })),
    { message: 'Ollama HTTP 500' },
  )
  await assert.rejects(
    embed([' '], async () => assert.fail()),
    /input/,
  )
})
