import { setTimeout as sleep } from 'node:timers/promises'
import { provider } from './embeddingProvider.mjs'
import { claim, recover, progress, fail, succeed } from './jobs.mjs'
import { withIndexLock } from './indexLock.mjs'
import { indexQuestions } from './indexQuestions.mjs'
import { qdrant } from './qdrant.mjs'

export function requireLocal() {
  if (provider.name !== 'ollama' || process.env.OPENAI_API_KEY || process.env.INTERVIEW_OPENAI_API_KEY)
    throw Error('Worker requires local-only configuration')
}

// Only these fixed codes reach PostgreSQL and logs.
export function failure(error) {
  const message = typeof error?.message === 'string' ? error.message : ''
  if (message.startsWith('Ollama model bge-m3 is missing')) return ['model_missing', false]
  if (message.startsWith('Ollama model changed')) return ['model_changed', false]
  if (message.startsWith('Incompatible collection')) return ['incompatible_collection', false]
  if (message.startsWith('Invalid ') || error instanceof SyntaxError) return ['invalid_output', false]
  if (/^Ollama (is unavailable|HTTP (408|429|5\d\d))/.test(message)) return ['model_unavailable', true]
  if (/^Qdrant HTTP (408|429|5\d\d)/.test(message) || error?.name === 'TimeoutError' ||
      message === 'fetch failed') return ['index_unavailable', true]
  if (error?.name === 'AbortError') return ['interrupted', true]
  return ['index_failed', false]
}

export async function runOnce(db, {
  signal,
  client = qdrant('http://qdrant:6333', 15000),
  generate = provider.embed,
  getRevision = provider.revision,
} = {}) {
  requireLocal()
  // Avoid opening a dedicated lock session on every idle poll.
  const ready = await db.query(`
    SELECT 1 FROM background_jobs WHERE kind='index_local_embeddings'
      AND (state='running' OR (state IN ('queued','retry_wait') AND available_at <= now()))`)
  if (!ready.rowCount || signal?.aborted) return
  const lock = await withIndexLock(db, async (connection, verify) => {
    // Only the lock holder can conclude that a previous attempt was abandoned.
    const abandoned = await recover(connection)
    if (abandoned) return abandoned
    const job = await claim(connection)
    if (!job) return
    const check = async () => {
      signal?.throwIfAborted()
      await verify()
    }
    try {
      await indexQuestions(client, {
        generate, getRevision, check, log: () => {},
        progress: (counts) => progress(connection, job, counts),
      })
    } catch (error) {
      // Never write job state from a replacement connection after lock loss.
      await verify()
      return fail(connection, job, ...failure(error))
    }
    await verify()
    return succeed(connection, job)
  })
  return lock.result
}

export async function worker(db, signal, log = console.log, pause = sleep) {
  requireLocal()
  let delay = 5000
  while (!signal.aborted) {
    let wait = 5000
    try {
      const job = await runOnce(db, { signal })
      if (job) log(job)
      delay = 5000
    } catch {
      log({ error_code: 'database_unavailable', retry_ms: delay })
      wait = delay
      delay = Math.min(delay * 2, 30000)
    }
    await pause(wait, undefined, { signal }).catch((error) => {
      if (!signal.aborted) throw error
    })
  }
}

if (import.meta.main) {
  const stop = new AbortController()
  for (const event of ['SIGINT', 'SIGTERM']) process.once(event, () => stop.abort())
  let db
  try {
    requireLocal()
    db = (await import('./database.mjs')).pool
    await worker(db, stop.signal)
  } catch {
    console.error({ error_code: 'worker_configuration' })
    process.exitCode = 1
  } finally {
    await db?.end()
  }
}
