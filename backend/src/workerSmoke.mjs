import { setTimeout as sleep } from 'node:timers/promises'
import { enqueue, status } from './jobs.mjs'
import { pool } from './database.mjs'
import questions from '../../src/data/questions.json' with { type: 'json' }

// Explicit operator check. The worker performs all model and vector operations.
async function measure() {
  const { id } = await enqueue(pool)
  const start = performance.now()
  while (performance.now() - start < 90 * 60 * 1000) {
    const [job] = await status(pool, id)
    if (job.state === 'failed' || job.state === 'succeeded') {
      console.log({ ...job, elapsed_ms: Math.round(performance.now() - start) })
      if (job.state === 'failed') throw Error()
      return job
    }
    if (job.state === 'queued' && performance.now() - start > 60000) throw Error()
    await sleep(250)
  }
  throw Error()
}

try {
  const first = await measure()
  const repeat = await measure()
  const total = questions.length + new Set(questions.flatMap((q) => q.skills)).size
  if (
    first.questions_written + first.skills_written + first.skipped !== total ||
    repeat.id === first.id || repeat.questions_written || repeat.skills_written ||
    repeat.batches || repeat.skipped !== total
  ) throw Error()
} catch {
  console.error('بررسی صف یا اجرای تکراری ناموفق بود. وضعیت کارها را بررسی کنید.')
  process.exitCode = 1
} finally {
  await pool.end()
}
