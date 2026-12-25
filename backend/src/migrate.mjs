import { createHash } from 'node:crypto'
import { readdir, readFile } from 'node:fs/promises'
import { pool, transaction } from './database.mjs'

const directory = new URL('../migrations/', import.meta.url)
export async function migrate(db) {
  const versions = (await readdir(directory)).filter((name) => /^\d+_.*\.sql$/.test(name)).sort()
  await transaction(db, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(50321)')
    await client.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      version text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now()
    )`)
    for (const version of versions) {
      const sql = await readFile(new URL(version, directory), 'utf8')
      const checksum = createHash('sha256').update(sql).digest('hex')
      const { rows } = await client.query('SELECT checksum FROM schema_migrations WHERE version=$1', [
        version,
      ])
      if (rows.length) {
        if (rows[0].checksum !== checksum) throw Error('Applied migration has changed: ' + version)
        continue
      }
      await client.query(sql)
      await client.query('INSERT INTO schema_migrations (version,checksum) VALUES ($1,$2)', [
        version,
        checksum,
      ])
    }
  })
}

if (import.meta.main) {
  try {
    await migrate(pool)
  } finally {
    await pool.end()
  }
}
