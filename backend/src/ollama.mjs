import { measureInputs, validVector } from './embeddings.mjs'

export const model = 'bge-m3'
export const dimensions = 1024
export const estimate = (inputs) => ({ ...measureInputs(inputs), maxUsd: 0 })
const missing =
  'Ollama model bge-m3 is missing. Run docker compose exec -T ollama ollama pull bge-m3 when ready.'

async function call(path, request, input) {
  let response
  try {
    response = await request('http://ollama:11434/api/' + path, {
      redirect: 'error',
      signal: AbortSignal.timeout(input ? 180000 : 10000),
      ...(input
        ? {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ model, input, truncate: false }),
          }
        : { method: 'GET' }),
    })
  } catch {
    throw Error('Ollama is unavailable. Check the local ollama service.')
  }
  if (response.status === 404 && input) throw Error(missing)
  if (!response.ok) throw Error('Ollama HTTP ' + response.status)
  return response.json().catch(() => {
    throw Error('Invalid Ollama response')
  })
}
const matches = (name) => name === model || name === model + ':latest'

// A subsequent manual pull can change the weights behind the same tag.
export async function revision(request = fetch) {
  const body = await call('tags', request)
  if (!Array.isArray(body?.models)) throw Error('Invalid Ollama model list')
  const installed = body.models.find((m) => matches(m?.name))
  if (!installed) throw Error(missing)
  if (!/^(?:sha256:)?[0-9a-f]{64}$/.test(installed.digest)) throw Error('Invalid Ollama model digest')
  return installed.digest
}

export async function embed(input, request = fetch) {
  estimate(input)
  if (!input.length || input.length > 32) throw Error('Invalid batch size')
  const body = await call('embed', request, input)
  const vectors = body?.embeddings
  if (
    !matches(body?.model) ||
    !Array.isArray(vectors) ||
    vectors.length !== input.length ||
    !vectors.every((v) => validVector(v, dimensions))
  )
    throw Error('Invalid Ollama embeddings')
  const tokens = body.prompt_eval_count ?? 0
  if (!Number.isSafeInteger(tokens) || tokens < 0) throw Error('Invalid Ollama token count')
  return { vectors, tokens, usd: 0 }
}
