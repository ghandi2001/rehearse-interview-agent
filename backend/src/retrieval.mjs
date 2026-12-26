import { skills, skillDoc, questionDoc } from './indexQuestions.mjs'
import { qdrant, skillsIndex } from './qdrant.mjs'
import { validVector, provider } from './embeddingProvider.mjs'
import { listQuestions } from './questions.mjs'
import roles from '../../src/data/roles.json' with { type: 'json' }

export function validQuery(input) {
  if (
    !input ||
    Object.keys(input).sort().join(',') !== 'level,role,skills' ||
    !roles.some((r) => r.id === input.role) ||
    !['junior', 'mid', 'senior'].includes(input.level)
  )
    return false
  const refs = input.skills
  return (
    Array.isArray(refs) &&
    refs.length > 0 &&
    refs.length <= 12 &&
    refs.every(
      (pair) =>
        Array.isArray(pair) &&
        pair.length === 2 &&
        Number.isInteger(pair[0]) &&
        pair[0] >= 0 &&
        pair[0] < skills.length &&
        [1, 2].includes(pair[1]),
    ) &&
    new Set(refs.map(([id]) => id)).size === refs.length
  )
}

export async function retrieve(input, rows, client = qdrant()) {
  const { role, level } = input
  const fallback = { mode: 'keyword', scores: {} }
  try {
    const refs = input.skills.map(([id, weight]) => ({ ...skillDoc(skills[id]), weight }))
    const vectors = await client.read(
      skillsIndex,
      refs.map((r) => r.id),
      true,
    )
    // Never combine points built from different model weights during a reindex.
    const revision = vectors[0]?.payload?.revision
    if (provider.revision && !revision) return fallback
    const query = new Array(provider.dimensions).fill(0)
    for (const ref of refs) {
      const p = vectors.find((v) => v.id === ref.id)
      if (
        !p ||
        p.payload?.revision !== revision ||
        p.payload?.fingerprint !== ref.payload.fingerprint ||
        !validVector(p.vector)
      )
        return fallback
      p.vector.forEach((value, i) => {
        query[i] += value * ref.weight
      })
    }
    // Cosine similarity is invariant to the length of this weighted sum.
    if (!validVector(query) || !rows.length) return fallback
    const hits = await client.search(query, role, level, rows.length)
    const scores = {}
    for (const row of rows) {
      const expected = questionDoc(row)
      const hit = hits.find((p) => p.id === expected.id)
      if (
        row.role !== role ||
        row.level !== level ||
        hit?.payload?.revision !== revision ||
        hit?.payload?.fingerprint !== expected.payload.fingerprint ||
        !Number.isFinite(hit.score)
      )
        return fallback
      scores[row.id] = hit.score
    }
    return { mode: 'semantic', scores }
  } catch {
    return fallback
  }
}

export async function retrieval(db, req, reply) {
  if (req.headers['content-type'] !== 'application/json')
    return reply(415, { error: 'نوع داده نامعتبر است.' })
  let input
  try {
    let body = ''
    req.setEncoding('utf8')
    for await (const chunk of req) {
      body += chunk
      if (Buffer.byteLength(body) > 1024) return reply(413, { error: 'درخواست بزرگ است.' })
    }
    input = JSON.parse(body)
    if (!validQuery(input)) throw Error()
  } catch {
    return reply(400, { error: 'درخواست نامعتبر است.' })
  }
  const rows = await listQuestions(db, input)
  return reply(200, await retrieve(input, rows))
}
