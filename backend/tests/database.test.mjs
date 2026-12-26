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
  const { rows } = await db.query('SELECT version FROM schema_migrations ORDER BY version')
  assert.deepEqual(rows, [{ version: '001_initial.sql' }, { version: '002_background_jobs.sql' }])
  const tables = await db.query('SELECT tablename FROM pg_tables WHERE schemaname=$1', [schema])
  assert.equal(tables.rowCount, 11)
})

import { seed } from '../src/seed.mjs'
import bank from '../../src/data/questions.json' with { type: 'json' }

test('repeating the curated import preserves records, links and evaluation counts', async () => {
  await migrate(db)
  const first = await seed(db)
  assert.deepEqual(await seed(db), first)
  const { rows } = await db.query(`SELECT (to_jsonb(q)-'position'-'dataset'-'provenance') ||
 jsonb_build_object('source',q.provenance,'skills',array_agg(s.skill ORDER BY s.position)) AS item
 FROM questions q JOIN question_skills s ON q.id=s.question_id GROUP BY q.id ORDER BY q.position`)
  assert.deepEqual(
    rows.map((row) => row.item),
    bank,
  )
  for (const [table, count] of Object.entries({
    roles: 20,
    questions: 500,
    skills: first.skills,
    question_sources: 3,
    evaluation_runs: 1,
  })) {
    assert.equal((await db.query('SELECT count(*)::int AS n FROM ' + table)).rows[0].n, count)
  }
})
test('invalid edits and duplicate records cannot change the active bank', async () => {
  await migrate(db)
  await seed(db)
  await assert.rejects(seed(db, [...bank, bank[0]]), /Duplicate/)
  const copy = structuredClone(bank)
  copy[42].role = 'invalid'
  await assert.rejects(seed(db, copy), /Invalid question/)
  assert.equal((await db.query('SELECT id FROM questions')).rowCount, 500)
})
