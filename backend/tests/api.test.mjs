import { test, before, after } from 'node:test'
import { once } from 'node:events'
import { randomUUID } from 'node:crypto'
import assert from 'node:assert/strict'
import { connectPool, pool } from '../src/database.mjs'
import { migrate } from '../src/migrate.mjs'
import { seed } from '../src/seed.mjs'
import { createApi } from '../src/index.mjs'
import bank from '../../src/data/questions.json' with { type: 'json' }
import roles from '../../src/data/roles.json' with { type: 'json' }

const schema = 'api_' + randomUUID().replaceAll('-', '')
const db = connectPool('-c search_path=' + schema)
const server = createApi(db)
let base
before(async () => {
  await pool.query('CREATE SCHEMA ' + schema)
  await migrate(db)
  await seed(db)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  base = 'http://127.0.0.1:' + server.address().port + '/api/'
})
after(async () => {
  server.close()
  await db.end()
  await pool.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE')
  await pool.end()
})
const get = (path) => fetch(base + path)
test('catalog preserves every field and the ordering used by deterministic replay', async () => {
  assert.deepEqual(await (await get('roles')).json(), roles)
  assert.deepEqual(await (await get('questions')).json(), bank)
  assert.deepEqual(new Set(await (await get('skills')).json()), new Set(bank.flatMap((q) => q.skills)))
  assert.deepEqual(
    await (await get('questions/react-10')).json(),
    bank.find((q) => q.id === 'react-10'),
  )
})
test('catalog combines role, level and skill filters and rejects invalid queries', async () => {
  const rows = await (await get('questions?role=react&level=mid&skill=react.memo')).json()
  assert.deepEqual(
    rows.map((q) => q.id),
    ['react-10'],
  )
  assert.equal((await get('questions/missing')).status, 404)
  for (const q of ['level=other', 'level=mid&level=senior', 'job=foo', 'skill='])
    assert.equal((await get('questions?' + q)).status, 400)
})

const post = (path, body, token) =>
  fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + token },
    body: JSON.stringify(body),
  })
const config = { mode: 'technical', role: 'react', level: 'mid', length: 4 }
const answer = {
  turn: 1,
  questionId: 'react-10',
  skipped: false,
  followUp: false,
  matched: [true, false],
}
const load = ({ id, token }) =>
  fetch(base + 'interviews/' + id, { headers: { Authorization: 'Bearer ' + token } })
test('only the session holder can read or advance anonymous progress', async () => {
  const session = await (await post('interviews', config)).json()
  const { token, id } = session
  const other = await (await post('interviews', config)).json()
  const path = 'interviews/' + id
  assert.equal((await get(path)).status, 404)
  assert.equal((await load({ ...session, token: other.token })).status, 404)
  assert.equal((await post(path + '/answers', answer, other.token)).status, 404)
  assert.equal((await post(path + '/finish', {}, other.token)).status, 404)
  const attempts = await Promise.all([1, 2].map(() => post(path + '/answers', answer, token)))
  assert.deepEqual(attempts.map((r) => r.status).sort(), [201, 409])
  const follow = { ...answer, turn: 2, followUp: true, skipped: true, matched: null }
  assert.equal((await post(path + '/answers', follow, token)).status, 201)
  assert.equal((await post(path + '/answers', { ...answer, turn: 3 }, token)).status, 409)
  assert.equal((await post(path + '/finish', {}, token)).status, 200)
  assert.equal(
    (await post(path + '/answers', { ...answer, turn: 3, questionId: 'react-09' }, token)).status,
    409,
  )
  const saved = await (await load(session)).json()
  assert.deepEqual(saved.answers, [answer, follow])
  assert.ok(saved.finished_at)
  assert.equal(saved.token_hash, undefined)
  assert.equal(saved.token, undefined)
})
test('session input rejects document fields, raw answers and out-of-scope question IDs', async () => {
  for (const bad of [{ resume: 'synthetic' }, { length: 9 }, { role: 'missing' }])
    assert.equal((await post('interviews', { ...config, ...bad })).status, 400)
  const { id, token } = await (await post('interviews', config)).json()
  for (const bad of [
    { answer: 'synthetic' },
    { questionId: 'python-09' },
    { questionId: 'react-01' },
    { matched: [true, 'no'] },
    { matched: null },
  ]) {
    assert.equal((await post('interviews/' + id + '/answers', { ...answer, ...bad }, token)).status, 400)
  }
  assert.equal((await post('interviews/' + id + '/answers', { ...answer, turn: 2 }, token)).status, 409)
  assert.deepEqual((await (await load({ id, token })).json()).answers, [])
})
test('ordinary practice persists only the turn and status flags', async () => {
  const { id, token } = await (
    await post('interviews', { mode: 'practice', role: null, level: null, length: 6 })
  ).json()
  const turn = { ...answer, questionId: null, matched: null }
  assert.equal((await post('interviews/' + id + '/answers', turn, token)).status, 201)
  assert.deepEqual((await (await load({ id, token })).json()).answers, [turn])
})

test('retrieval only accepts bounded numeric skill references for known catalog segments', async () => {
  const body = { role: 'frontend', level: 'junior', skills: [[0, 2]] }
  for (const bad of [
    { ...body, job: 'synthetic' },
    { ...body, skills: [] },
    { ...body, level: 'other' },
  ])
    assert.equal((await post('retrieval', bad)).status, 400)
  const res = await post('retrieval', body)
  assert.equal(res.status, 200)
  const { mode, scores } = await res.json()
  assert.ok(['keyword', 'semantic'].includes(mode))
  assert.deepEqual(Object.keys(scores), mode === 'semantic' ? bank.slice(0, 8).map((q) => q.id) : [])
})

test('generation requires ownership and the latest eligible answer, even when disabled', async () => {
  const original = process.env.INTERVIEW_PROVIDER
  process.env.INTERVIEW_PROVIDER = 'disabled'
  try {
    const { id, token } = await (await post('interviews', config)).json()
    const path = 'interviews/' + id
    const generate = (body = { turn: 1 }, key = token) => post(path + '/generate', body, key)
    assert.equal((await generate(undefined, '0'.repeat(64))).status, 404)
    assert.equal((await generate()).status, 409)
    assert.equal((await post(path + '/answers', answer, token)).status, 201)
    assert.equal((await generate({ turn: 1, answer: 'private' })).status, 400)
    assert.equal((await generate({ turn: 1, matched: [true, true] })).status, 400)
    assert.equal((await generate()).status, 503)
    assert.equal((await post(path + '/finish', {}, token)).status, 200)
    assert.equal((await generate()).status, 409)
  } finally {
    if (original === undefined) delete process.env.INTERVIEW_PROVIDER
    else process.env.INTERVIEW_PROVIDER = original
  }
})
