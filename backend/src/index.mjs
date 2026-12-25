import { seed } from './seed.mjs'
import { migrate } from './migrate.mjs'
import { createServer } from 'node:http'
import { pool } from './database.mjs'

export function createApi(db) {
  return createServer(async (req, res) => {
    const reply = (status, data) =>
      res
        .writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
        .end(JSON.stringify(data))
    try {
      if (req.method === 'GET' && req.url === '/api/health') {
        await db.query('SELECT 1')
        return reply(200, { ready: true })
      }
      return reply(404, { error: 'یافت نشد.' })
    } catch {
      return reply(503, { error: 'پایگاه داده در دسترس نیست.' })
    }
  })
}

if (import.meta.main) {
  await migrate(pool)
  await seed(pool)
  createApi(pool).listen(3000, '0.0.0.0')
}
