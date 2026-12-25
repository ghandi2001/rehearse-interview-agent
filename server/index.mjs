import { createServer } from 'node:http'
import { readFile, readdir } from 'node:fs/promises'
import { extname } from 'node:path'
import { retrieve, seed, validVector } from './coaching.mjs'

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.mjs': 'text/javascript',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
}
const assets = new Set(await readdir('dist', { recursive: true }))
let ready = false
async function initialize() {
  try {
    await seed()
    ready = true
    console.log('Coaching index ready.')
  } catch (e) {
    console.warn('Coaching index unavailable. Retrying in 5s.', e.message)
    setTimeout(initialize, 5000)
  }
}
initialize()

createServer(async (req, res) => {
  const reply = (status, data) =>
    res.writeHead(status, { 'Content-Type': 'application/json' }).end(JSON.stringify(data))
  const path = req.url.split('?')[0]
  res.setHeader('X-Content-Type-Options', 'nosniff')
  if (path === '/health') return reply(ready ? 200 : 503, { ready })
  if (path === '/api/coach' && req.method === 'POST') {
    if (!ready) return reply(503, { error: 'Index unavailable' })
    if (req.headers['content-type'] !== 'application/json') return reply(415, { error: 'Expected JSON' })
    let query
    try {
      let body = ''
      for await (const chunk of req) {
        body += chunk
        if (body.length > 512) return reply(413, { error: 'Vector too large' })
      }
      query = JSON.parse(body)
      if (!validVector(query)) throw Error()
    } catch {
      return reply(400, { error: 'Invalid vector' })
    }
    try {
      return reply(200, { hint: await retrieve(query) })
    } catch {
      if (ready) {
        ready = false
        initialize()
      }
      return reply(503, { error: 'Index unavailable' })
    }
  }
  if (
    process.env.BACKEND_URL &&
    /^\/api\/(health|roles|skills|questions(?:\/[a-z0-9-]+)?)$/.test(path) &&
    req.method === 'GET'
  ) {
    try {
      const result = await fetch(process.env.BACKEND_URL + req.url, {
        signal: AbortSignal.timeout(4000),
      })
      res.setHeader('Cache-Control', 'no-store')
      return reply(result.status, await result.json())
    } catch {
      return reply(503, { error: 'سرویس در دسترس نیست.' })
    }
  }
  const file = path === '/' ? 'index.html' : path.slice(1)
  if (req.method === 'GET' && assets.has(file) && mime[extname(file)]) {
    try {
      const body = await readFile('dist/' + file)
      return res.writeHead(200, { 'Content-Type': mime[extname(file)] }).end(body)
    } catch {
      return reply(500, { error: 'Asset unavailable' })
    }
  }
  return reply(404, { error: 'Not found' })
}).listen(8080, '0.0.0.0')
