import test from 'node:test'
import assert from 'node:assert/strict'
import { retrieve, validQuery } from '../src/retrieval.mjs'
import { questionDoc, skills, skillDoc } from '../src/indexQuestions.mjs'
import { qdrant } from '../src/qdrant.mjs'
import bank from '../../src/data/questions.json' with { type: 'json' }
const rows = bank.filter((q) => q.role === 'react' && q.level === 'mid')
const query = {
  role: 'react',
  level: 'mid',
  skills: [
    [skills.indexOf('React.memo'), 2],
    [skills.indexOf('useMemo'), 1],
  ],
}
const vectors = query.skills.map(([i], j) => ({
  ...skillDoc(skills[i]),
  vector: Array.from({ length: 3072 }, (_, k) => Number(k === j)),
}))
const hits = rows.map((row, i) => ({ ...questionDoc(row), score: i / 10 }))
test('weighted search with strict role and level filters, only scores returned', async () => {
  const client = qdrant('http://fixture', 500, async (url, options) => {
    const body = JSON.parse(options.body)
    if (url.endsWith('/points')) return Response.json({ result: vectors.slice().reverse() })
    assert.deepEqual(body.query.slice(0, 3), [2, 1, 0])
    assert.deepEqual(body.filter.must, [
      { key: 'role', match: { value: 'react' } },
      { key: 'level', match: { value: 'mid' } },
    ])
    return Response.json({ result: { points: hits } })
  })
  assert.deepEqual(await retrieve(query, rows, client), {
    mode: 'semantic',
    scores: Object.fromEntries(rows.map((q, i) => [q.id, i / 10])),
  })
})
test('missing, stale, malformed or unreachable vectors revert to keyword order', async () => {
  for (const client of [
    { read: async () => [] },
    { read: async () => vectors, search: async () => hits.slice(1) },
    { read: async () => vectors, search: async () => hits.map((h) => ({ ...h, payload: {} })) },
    {
      read: async () => {
        throw Error()
      },
    },
  ])
    assert.deepEqual(await retrieve(query, rows, client), { mode: 'keyword', scores: {} })
})
test('reject any raw text, extra fields, unknown skills or repeated identifiers', () => {
  assert.equal(validQuery(query), true)
  for (const changes of [
    { role: 'unknown' },
    { resume: 'private' },
    { skills: ['SQL'] },
    { skills: [[216, 2]] },
    {
      skills: [
        [1, 2],
        [1, 1],
      ],
    },
    { skills: [[2, 3]] },
    { skills: [] },
  ])
    assert.equal(validQuery({ ...query, ...changes }), false)
})
