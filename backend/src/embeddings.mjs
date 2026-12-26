export const model = 'text-embedding-3-large'
export const dimensions = 3072
const usdPerToken = 0.13 / 1_000_000
export const budget = 0.05

// A byte-level tokenizer cannot produce more input tokens than UTF-8 bytes.
export function measureInputs(inputs) {
  let bytes = 0
  for (const input of inputs) {
    if (typeof input !== 'string' || !input.trim() || Buffer.byteLength(input) > 8191)
      throw Error('Invalid embedding input')
    bytes += Buffer.byteLength(input)
  }
  return { count: inputs.length, bytes }
}

export function estimate(inputs) {
  const { count, bytes } = measureInputs(inputs)
  const maxUsd = bytes * usdPerToken
  if (maxUsd > budget) throw Error('Embedding budget exceeded')
  return { count, bytes, maxUsd }
}

export const validVector = (v, size = dimensions) =>
  Array.isArray(v) && v.length === size && v.every(Number.isFinite) && v.some((x) => x !== 0)

export async function embed(input, request = fetch) {
  estimate(input)
  if (!input.length || input.length > 32) throw Error('Invalid batch size')
  const key = process.env.OPENAI_API_KEY
  if (!key) throw Error('Missing OPENAI_API_KEY')
  const response = await request('https://api.openai.com/v1/embeddings', {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(60000),
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ input, model, encoding_format: 'float', dimensions }),
  })
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    const code = body?.error?.code
    const reason = [
      'insufficient_quota',
      'credit_balance_exhausted',
      'invalid_api_key',
      'rate_limit_exceeded',
      'model_not_found',
      'unsupported_country_region_territory',
    ].includes(code)
      ? ' ' + code
      : ''
    throw Error('OpenAI HTTP ' + response.status + reason)
  }
  const data = body?.data
  const tokens = body?.usage?.total_tokens
  if (
    body?.model !== model ||
    !Number.isSafeInteger(tokens) ||
    tokens <= 0 ||
    !Array.isArray(data) ||
    data.length !== input.length ||
    data
      .sort((a, b) => a.index - b.index)
      .some((item, i) => item.index !== i || !validVector(item.embedding))
  )
    throw Error('Invalid embedding response')
  return { vectors: data.map((x) => x.embedding), tokens, usd: tokens * usdPerToken }
}
