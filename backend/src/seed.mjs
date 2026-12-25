import { createHash } from 'node:crypto'
import roles from '../../src/data/roles.json' with { type: 'json' }
import questions from '../../src/data/questions.json' with { type: 'json' }
import sources from '../../src/data/sources.json' with { type: 'json' }
import results from '../../eval/technical.results.json' with { type: 'json' }
import { pool, transaction } from './database.mjs'
import { migrate } from './migrate.mjs'

const text = (value) => typeof value === 'string' && value.trim().length > 0
const list = (items, size) =>
  Array.isArray(items) &&
  items.length > 0 &&
  items.every(text) &&
  new Set(items).size === items.length &&
  (size === undefined || items.length === size)

export function validateBank(bank) {
  const ids = new Set(roles.map((r) => r.id))
  if (
    ids.size !== 20 ||
    roles.length !== 20 ||
    roles.some((r) => !text(r.fa) || !text(r.en) || !list(r.aliases) || !list(r.skills))
  )
    throw Error('Invalid roles')
  for (const field of ['id', 'question_en', 'question_fa']) {
    if (new Set(bank.map((q) => q[field])).size !== bank.length) throw Error('Duplicate ' + field)
  }
  for (const q of bank) {
    const source = sources[q.source?.dataset]
    const external = q.source?.dataset !== 'original'
    if (
      !ids.has(q.role) ||
      !text(q.id) ||
      !text(q.category) ||
      !text(q.question_fa) ||
      !text(q.question_en) ||
      !text(q.hint_fa) ||
      !text(q.reference_answer_fa) ||
      !list(q.skills) ||
      !q.skills.includes(q.category) ||
      !list(q.expected_concepts, 2) ||
      !list(q.follow_ups, 3) ||
      !q.expected_concepts.every((term) => q.reference_answer_fa.includes(term)) ||
      !source ||
      !Object.hasOwn(sources, q.source.dataset) ||
      (external &&
        (!Number.isInteger(q.source.row) || q.source.row < 1 || q.source.row > source.rows)) ||
      (q.source.dataset === 'landthelab'
        ? !text(q.source.url) || !['High', 'Very high'].includes(q.reported_frequency)
        : q.reported_frequency !== null)
    )
      throw Error('Invalid question ' + q.id)
  }
  if (bank.length !== 500) throw Error('Incomplete bank')
  for (const role of ids) {
    const group = bank.filter((q) => q.role === role)
    for (const [level, count] of Object.entries({ junior: 8, mid: 9, senior: 8 })) {
      if (group.filter((q) => q.level === level).length !== count) throw Error('Incomplete role ' + role)
    }
  }
}

export async function seed(db, bank = questions) {
  validateBank(bank)
  const skills = [...new Set(bank.flatMap((q) => q.skills))]
  const revision = createHash('sha256').update(JSON.stringify(results)).digest('hex')
  const passed = results.filter((item) => item.runs.every((run) => run.pass)).length
  await transaction(db, async (client) => {
    await client.query('SELECT pg_advisory_xact_lock(50321)')
    for (const [key, metadata] of Object.entries(sources)) {
      await client.query(
        `INSERT INTO question_sources(dataset,metadata) VALUES ($1,$2)
      ON CONFLICT(dataset) DO UPDATE SET metadata=excluded.metadata`,
        [key, metadata],
      )
    }
    for (const [position, r] of roles.entries()) {
      await client.query(
        `INSERT INTO roles(id,fa,en,aliases,skills,position) VALUES ($1,$2,$3,$4,$5,$6)
      ON CONFLICT(id) DO UPDATE SET fa=excluded.fa,en=excluded.en,aliases=excluded.aliases,
      skills=excluded.skills,position=excluded.position`,
        [r.id, r.fa, r.en, r.aliases, r.skills, position],
      )
    }
    await client.query('INSERT INTO skills(name) SELECT unnest($1::text[]) ON CONFLICT DO NOTHING', [
      skills,
    ])
    const records = bank.map(({ source, ...q }, position) => ({
      ...q,
      dataset: source.dataset,
      provenance: source,
      position,
    }))
    await client.query(
      `INSERT INTO questions SELECT * FROM jsonb_populate_recordset(NULL::questions,$1::jsonb)
    ON CONFLICT(id) DO UPDATE SET
      role=excluded.role,level=excluded.level,category=excluded.category,question_fa=excluded.question_fa,
      question_en=excluded.question_en,expected_concepts=excluded.expected_concepts,
      reference_answer_fa=excluded.reference_answer_fa,follow_ups=excluded.follow_ups,hint_fa=excluded.hint_fa,
      dataset=excluded.dataset,provenance=excluded.provenance,reported_frequency=excluded.reported_frequency,
      position=excluded.position`,
      [JSON.stringify(records)],
    )
    // Refresh only the mappings owned by this import. Session foreign keys remain intact.
    await client.query('DELETE FROM question_skills WHERE question_id=ANY($1::text[])', [
      bank.map((q) => q.id),
    ])
    const links = bank.flatMap((q) =>
      q.skills.map((skill, position) => ({ question_id: q.id, skill, position })),
    )
    await client.query(
      'INSERT INTO question_skills SELECT * FROM jsonb_populate_recordset(NULL::question_skills,$1::jsonb)',
      [JSON.stringify(links)],
    )
    await client.query(
      `INSERT INTO evaluation_runs(suite,revision,cases,passed) VALUES ('technical',$1,$2,$3)
    ON CONFLICT DO NOTHING`,
      [revision, results.length, passed],
    )
  })
  return { roles: roles.length, questions: bank.length, skills: skills.length }
}

if (import.meta.main) {
  try {
    await migrate(pool)
    console.log(await seed(pool))
  } finally {
    await pool.end()
  }
}
