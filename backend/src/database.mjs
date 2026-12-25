import { readFileSync } from 'node:fs'
import pg from 'pg'

export function connectPool(options) {
  const pool = new pg.Pool({
    options,
    password: process.env.PGPASSWORD_FILE
      ? readFileSync(process.env.PGPASSWORD_FILE, 'utf8').trimEnd()
      : process.env.PGPASSWORD,
    connectionTimeoutMillis: 2500,
    statement_timeout: 10000,
    max: 8,
  })
  pool.on('error', () => console.warn('PostgreSQL connection interrupted.'))

  return pool
}
export const pool = connectPool()

export async function transaction(db, work) {
  const client = await db.connect()
  try {
    await client.query('BEGIN')
    const result = await work(client)
    await client.query('COMMIT')
    return result
  } catch (error) {
    await client.query('ROLLBACK').catch(() => {})
    throw error
  } finally {
    client.release()
  }
}
