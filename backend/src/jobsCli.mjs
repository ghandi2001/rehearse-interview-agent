import { enqueue, status } from './jobs.mjs'

export async function command(db, args) {
  if (args.length === 1 && args[0] === 'enqueue') return enqueue(db)
  if (args.length === 1 && args[0] === 'status') return status(db)
  throw new TypeError('Invalid job command')
}

if (import.meta.main) {
  let pool
  try {
    ;({ pool } = await import('./database.mjs'))
    console.log(JSON.stringify(await command(pool, process.argv.slice(2)), null, 2))
  } catch (error) {
    console.error(error instanceof TypeError ? 'از enqueue یا status استفاده کنید.' : 'دسترسی به صف ممکن نیست.')
    process.exitCode = 1
  } finally {
    await pool?.end()
  }
}
