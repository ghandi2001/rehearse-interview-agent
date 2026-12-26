import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { pool, connectPool } from '../src/database.mjs'
import { withIndexLock } from '../src/indexLock.mjs'
import { manualIndex } from '../src/indexQuestions.mjs'
import { provider } from '../src/embeddingProvider.mjs'

const schema = 'lock_' + randomUUID().replaceAll('-', '')
const db = connectPool('-c search_path=' + schema)
before(() => pool.query('CREATE SCHEMA ' + schema))
after(async () => {
  await db.end()
  await pool.query('DROP SCHEMA ' + schema)
  await pool.end()
})

test('a second writer and the local CLI cannot start during a locked run', async () => {
  const result = await withIndexLock(db, async (_, check) => {
    await check()
    assert.deepEqual(await withIndexLock(db, () => assert.fail()), { acquired: false })
    if (provider.name === 'ollama')
      await assert.rejects(manualIndex({}, false, db), /already in progress/)
    await check()
    return 42
  })
  assert.deepEqual(result, { acquired: true, result: 42 })
})

test('failures release the lock and a disconnected owner cannot pass the write guard', async () => {
  await assert.rejects(withIndexLock(db, () => { throw Error('interrupted') }), /interrupted/)
  const result = await withIndexLock(db, async (client, check) => {
    await check()
    await pool.query('SELECT pg_terminate_backend($1, 3000)', [client.processID])
    await assert.rejects(check())
    assert.ok((await withIndexLock(db, (_, verify) => verify())).acquired)
  })
  assert.ok(result.acquired)
})
