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
