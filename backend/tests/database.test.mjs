import { test, after, before } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { pool, connectPool } from '../src/database.mjs'
import { migrate } from '../src/migrate.mjs'

const schema = 'test_' + randomUUID().replaceAll('-', '')
const db = connectPool('-c search_path=' + schema)
before(async () => {
  await pool.query('CREATE SCHEMA ' + schema)
})
after(async () => {
  await db.end()
  await pool.query('DROP SCHEMA IF EXISTS ' + schema + ' CASCADE')
  await pool.end()
})

test('concurrent migration attempts apply each version once', async () => {
  await Promise.all([migrate(db), migrate(db)])
  const { rows } = await db.query('SELECT version FROM schema_migrations')
  assert.deepEqual(rows, [{ version: '001_initial.sql' }])
  const tables = await db.query('SELECT tablename FROM pg_tables WHERE schemaname=$1', [schema])
  assert.equal(tables.rowCount, 10)
})
