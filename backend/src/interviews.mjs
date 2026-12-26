import { configured } from './openaiInterviewer.mjs'
import { generateTurn } from './generation.mjs'
import { randomBytes, createHash } from 'node:crypto'
import { transaction } from './database.mjs'

const digest = (token) => createHash('sha256').update(token).digest()
const exact = (object, keys) =>
  Object.keys(object).length === keys.length && keys.every((k) => Object.hasOwn(object, k))
const invalid = [400, { error: 'دادهٔ جلسه نامعتبر است.' }]
const missing = [404, { error: 'جلسه پیدا نشد.' }]
const conflict = [409, { error: 'ترتیب یا وضعیت جلسه تغییر کرده است.' }]

async function create(db, body) {
  if (!exact(body, ['mode', 'role', 'level', 'length']) || ![4, 6, 8].includes(body.length))
    return invalid
  const { mode, role, level, length } = body
  if (mode === 'technical') {
    if (
      typeof role !== 'string' ||
      !/^[a-z0-9]{1,32}$/.test(role) ||
      !['junior', 'mid', 'senior'].includes(level)
    )
      return invalid
    if (!(await db.query('SELECT id FROM roles WHERE id=$1', [role])).rowCount) return invalid
  } else if (mode !== 'practice' || role !== null || level !== null) return invalid
  const token = randomBytes(32).toString('hex')
  const { rows } = await db.query(
    `INSERT INTO interviews(token_hash,mode,role,level,length)
 VALUES ($1,$2,$3,$4,$5) RETURNING id`,
    [digest(token), mode, role, level, length],
  )
  return [201, { id: rows[0].id, token, generationEnabled: configured() }]
}

async function record(client, session, body) {
  if (!exact(body, ['turn', 'questionId', 'followUp', 'skipped', 'matched'])) return invalid
  const { turn, questionId, followUp, skipped, matched } = body
  const technical = session.mode === 'technical'
  if (
    !Number.isInteger(turn) ||
    turn < 1 ||
    turn > session.length ||
    typeof skipped !== 'boolean' ||
    typeof followUp !== 'boolean'
  )
    return invalid
  if (technical) {
    if (typeof questionId !== 'string' || !/^[a-z0-9-]{1,64}$/.test(questionId)) return invalid
    const question = await client.query(
      'SELECT id FROM questions WHERE id=$1 AND role=$2 AND level=$3',
      [questionId, session.role, session.level],
    )
    if (!question.rowCount) return invalid
  } else if (questionId !== null) return invalid
  if (technical && !skipped) {
    if (!Array.isArray(matched) || matched.length !== 2 || !matched.every((v) => typeof v === 'boolean'))
      return invalid
  } else if (matched !== null) return invalid

  const { rows } = await client.query(
    'SELECT question_id,follow_up,skipped FROM answers WHERE interview_id=$1 ORDER BY turn',
    [session.id],
  )
  const last = rows.at(-1)
  if (session.finished_at || turn !== rows.length + 1) return conflict
  if (followUp !== !!(last && !last.skipped && !last.follow_up)) return conflict
  if (
    technical &&
    (followUp ? last.question_id !== questionId : rows.some((a) => a.question_id === questionId))
  )
    return conflict
  await client.query(
    'INSERT INTO answers(interview_id,turn,question_id,follow_up,skipped) VALUES ($1,$2,$3,$4,$5)',
    [session.id, turn, questionId, followUp, skipped],
  )
  if (matched)
    await client.query('INSERT INTO evaluations(interview_id,turn,matched) VALUES ($1,$2,$3)', [
      session.id,
      turn,
      matched,
    ])
  return [201, { turn }]
}

export async function interviews(db, req, reply) {
  const path = req.url.match(
    /^\/api\/interviews(?:\/([\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12})(?:\/(answers|finish|generate))?)?$/,
  )
  if (!path) return reply(...missing)
  const [, id, action] = path
  if (req.method !== (id && !action ? 'GET' : 'POST')) return reply(405, { error: 'روش نامعتبر است.' })
  let body
  if (req.method === 'POST') {
    if (req.headers['content-type'] !== 'application/json') return reply(415, invalid[1])
    let raw = ''
    for await (const chunk of req) {
      raw += chunk
      if (raw.length > 1024) return reply(413, invalid[1])
    }
    try {
      body = JSON.parse(raw)
    } catch {
      return reply(...invalid)
    }
    if (!body || Array.isArray(body) || typeof body !== 'object') return reply(...invalid)
  }
  if (!id) return reply(...(await create(db, body)))
  const token = req.headers.authorization?.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
  if (!token) return reply(...missing)
  // Serialize turn numbers and completion, including requests from two tabs.
  const result = await transaction(db, async (client) => {
    const { rows } = await client.query(
      `SELECT id,mode,role,level,length,started_at,finished_at FROM interviews
      WHERE id=$1 AND token_hash=$2 FOR UPDATE`,
      [id, digest(token)],
    )
    const session = rows[0]
    if (!session) return missing
    if (action === 'answers') return record(client, session, body)
    if (action === 'generate') {
      const latest = await client.query(
        `SELECT turn,question_id,follow_up,skipped,matched
         FROM answers LEFT JOIN evaluations USING (interview_id,turn)
         WHERE interview_id=$1 ORDER BY turn DESC LIMIT 1`,
        [id],
      )
      // Release the session lock and connection before calling the external service.
      return () => generateTurn(session, body, latest.rows[0])
    }
    if (action === 'finish') {
      if (!exact(body, [])) return invalid
      await client.query('UPDATE interviews SET finished_at=COALESCE(finished_at,now()) WHERE id=$1', [
        id,
      ])
      return [200, { finished: true }]
    }
    const answers = await client.query(
      `SELECT turn,question_id AS "questionId",follow_up AS "followUp",skipped,matched
    FROM answers LEFT JOIN evaluations USING (interview_id,turn) WHERE interview_id=$1 ORDER BY turn`,
      [id],
    )
    return [200, { ...session, answers: answers.rows }]
  })
  return reply(...(typeof result === 'function' ? await result() : result))
}
