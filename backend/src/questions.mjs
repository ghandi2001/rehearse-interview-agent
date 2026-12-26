const filters = ['role', 'level', 'skill']
const invalid = { error: 'فیلتر نامعتبر است.' }

export async function catalog(db, url, reply) {
  const { pathname, searchParams: params } = url
  if (pathname === '/api/roles') {
    const { rows } = await db.query('SELECT id,en,fa,aliases,skills FROM roles ORDER BY position')
    return reply(200, rows)
  }
  if (pathname === '/api/skills') {
    const { rows } = await db.query('SELECT name FROM skills ORDER BY name')
    return reply(
      200,
      rows.map((row) => row.name),
    )
  }
  const match = pathname.match(/^\/api\/questions(?:\/([a-z0-9-]+))?$/)
  if (!match) return reply(404, { error: 'یافت نشد.' })
  const id = match[1]
  for (const [key, value] of params) {
    if (
      id ||
      !filters.includes(key) ||
      params.getAll(key).length !== 1 ||
      !value.trim() ||
      value.length > 100 ||
      value.includes('\0')
    )
      return reply(400, invalid)
  }
  if (params.has('level') && !['junior', 'mid', 'senior'].includes(params.get('level')))
    return reply(400, invalid)

  const rows = await listQuestions(db, { id, ...Object.fromEntries(params) })
  if (id && !rows.length) return reply(404, { error: 'سؤال یافت نشد.' })
  return reply(200, id ? rows[0] : rows)
}

export async function listQuestions(db, { id, role, level, skill }) {
  const { rows } = await db.query(
    `SELECT q.id,q.role,q.level,q.category,q.question_fa,q.question_en,
   q.expected_concepts,q.reference_answer_fa,q.follow_ups,q.hint_fa,q.provenance AS source,
   q.reported_frequency,array_agg(s.skill ORDER BY s.position) AS skills
   FROM questions q JOIN question_skills s ON q.id=s.question_id
   WHERE ($1::text IS NULL OR q.id=$1) AND ($2::text IS NULL OR q.role=$2)
     AND ($3::text IS NULL OR q.level=$3)
     AND ($4::text IS NULL OR EXISTS (SELECT 1 FROM question_skills f
       WHERE f.question_id=q.id AND lower(f.skill)=lower($4)))
   GROUP BY q.id ORDER BY q.position`,
    [id, role, level, skill],
  )
  return rows
}
