import { createHash } from 'node:crypto'
import { dimensions, model } from './embeddings.mjs'

export const questionsIndex = 'rehearse_questions_v1'
export const skillsIndex = 'rehearse_skills_v1'
const hash = (value) => createHash('sha256').update(value).digest('hex')

export function document(key, text, metadata = {}) {
  const h = hash(key)
  const id = [
    h.slice(0, 8),
    h.slice(8, 12),
    '5' + h.slice(13, 16),
    '8' + h.slice(17, 20),
    h.slice(20, 32),
  ].join('-')
  const fingerprint = hash(JSON.stringify([model, dimensions, text, metadata]))
  return { id, text, payload: { key, model, fingerprint, ...metadata } }
}

export function qdrant(url = process.env.QDRANT_URL, timeout = 1200, request = fetch) {
  async function call(name, path = '', method = 'GET', body) {
    const res = await request(url + '/collections/' + name + path, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeout),
    })
    if (method === 'GET' && res.status === 404) return null
    if (!res.ok) throw Error('Qdrant HTTP ' + res.status)
    return (await res.json()).result
  }
  return {
    async ensure(name, dry = false) {
      const current = await call(name)
      if (!current) {
        if (!dry) await call(name, '', 'PUT', { vectors: { size: dimensions, distance: 'Cosine' } })
        return !dry
      }
      const vectors = current.config.params.vectors
      if (vectors.size !== dimensions || vectors.distance !== 'Cosine')
        throw Error('Incompatible collection ' + name)
      return true
    },
    read: (name, ids, with_vector = false) =>
      call(name, '/points', 'POST', { ids, with_payload: true, with_vector }),
    upsert: (name, points) => call(name, '/points?wait=true', 'PUT', { points }),
    async search(query, role, level, limit) {
      const must = Object.entries({ role, level }).map(([key, value]) => ({ key, match: { value } }))
      return (
        await call(questionsIndex, '/points/query', 'POST', {
          query,
          filter: { must },
          with_payload: true,
          limit,
        })
      ).points
    },
  }
}
