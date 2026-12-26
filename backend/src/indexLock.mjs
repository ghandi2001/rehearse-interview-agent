// One session per writer. Include the schema so test queues cannot lock the live index.
export async function withIndexLock(db, work) {
  const client = await db.connect()
  let lost = false
  const disconnect = () => { lost = true }
  client.on('error', disconnect)
  const check = async () => {
    if (lost) throw Error('Index lock lost')
    const { rowCount } = await client.query(`
      SELECT 1 FROM pg_locks WHERE locktype='advisory' AND pid=pg_backend_pid()
        AND classid=current_schema()::regnamespace::oid AND objid=50322 AND objsubid=2
        AND mode='ExclusiveLock' AND granted`)
    if (lost || !rowCount) throw Error('Index lock lost')
  }
  try {
    const { rows } = await client.query(
      'SELECT pg_try_advisory_lock(current_schema()::regnamespace::oid::int, 50322) AS acquired',
    )
    if (!rows[0].acquired) return { acquired: false }
    return { acquired: true, result: await work(client, check) }
  } finally {
    // Destroy the session so even a failed unlock cannot return a locked session to the pool.
    client.release(true)
  }
}
