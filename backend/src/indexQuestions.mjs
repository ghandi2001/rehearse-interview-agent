import { withIndexLock } from './indexLock.mjs'
import questions from '../../src/data/questions.json' with { type: 'json' }
import { provider, validVector } from './embeddingProvider.mjs'
import { document, qdrant, questionsIndex, skillsIndex } from './qdrant.mjs'

export const skills = [...new Set(questions.flatMap((q) => q.skills))]
export const skillDoc = (skill) => document(skill, skill)
export const questionDoc = (q) =>
  document(
    q.id,
    [q.role, q.category, ...q.skills, q.question_en, q.question_fa, ...q.expected_concepts].join('\n'),
    { role: q.role, level: q.level },
  )
const corpus = new Map([
  [questionsIndex, questions.map(questionDoc)],
  [skillsIndex, skills.map(skillDoc)],
])

export async function indexQuestions(
  client,
  {
    dry = false,
    generate = provider.embed,
    getRevision = provider.revision,
    log = console.log,
    check = async () => {},
    progress = async () => {},
  } = {},
) {
  const start = performance.now()
  // The dry run only inspects Qdrant. It works before the model is installed.
  const revision = dry ? undefined : await getRevision?.()
  log({
    provider: provider.name,
    model: provider.model,
    dimensions: provider.dimensions,
    revision: revision ?? (getRevision ? 'unchecked' : undefined),
  })
  const pending = new Map()
  for (const [name, docs] of corpus) {
    if (!dry) await check()
    const exists = await client.ensure(name, dry)
    const previous = exists
      ? await client.read(
          name,
          docs.map((d) => d.id),
        )
      : []
    const indexed = new Map(previous.map((p) => [p.id, p.payload]))
    const changed = docs.filter((d) => {
      const prior = indexed.get(d.id)
      return prior?.fingerprint !== d.payload.fingerprint || (revision && prior.revision !== revision)
    })
    pending.set(name, changed)
    log({ collection: name, total: docs.length, changed: changed.length })
  }
  const plan = provider.estimate([...pending.values()].flat().map((x) => x.text))
  log({ dry, ...plan })
  const counts = {
    questionsWritten: 0,
    skillsWritten: 0,
    skipped: questions.length + skills.length - plan.count,
    batches: 0,
  }
  if (!dry) await progress({ ...counts })
  let tokens = 0,
    usd = 0,
    written = 0
  if (!dry)
    for (const [name, docs] of pending) {
      for (let i = 0; i < docs.length; i += 32) {
        await check()
        const batch = docs.slice(i, i + 32)
        const result = await generate(batch.map((d) => d.text))
        if (
          !Array.isArray(result.vectors) ||
          result.vectors.length !== batch.length ||
          !result.vectors.every(validVector)
        )
          throw Error('Invalid embedding batch')
        if (revision && (await getRevision()) !== revision)
          throw Error('Ollama model changed during indexing. Restart the job.')
        tokens += result.tokens
        usd += result.usd
        log({ tokens, usd })
        await check()
        await client.upsert(
          name,
          batch.map(({ id, payload }, j) => ({
            id,
            payload: revision ? { ...payload, revision } : payload,
            vector: result.vectors[j],
          })),
        )
        written += batch.length
        counts[name === questionsIndex ? 'questionsWritten' : 'skillsWritten'] += batch.length
        counts.batches++
        await progress({ ...counts })
      }
    }
  return { written, tokens, usd, ...counts, durationMs: Math.round(performance.now() - start) }
}
export async function manualIndex(client, dry, db) {
  if (dry || provider.name !== 'ollama') return indexQuestions(client, { dry })
  const lock = await withIndexLock(db, (_, check) => indexQuestions(client, { check }))
  if (!lock.acquired) throw Error('Local indexing already in progress.')
  return lock.result
}

if (import.meta.main) {
  let db
  try {
    const args = process.argv.slice(2)
    if (args.length && args.join(' ') !== '--dry-run') throw Error('Invalid arguments')
    const dry = args.length > 0
    if (!dry && provider.name === 'ollama') db = (await import('./database.mjs')).pool
    console.log(await manualIndex(qdrant(process.env.QDRANT_URL, 15000), dry, db))
  } catch (error) {
    const message = error.message
    console.error(
      /^(Local indexing already|Ollama |OpenAI HTTP|Qdrant HTTP|Incompatible collection|Missing OPENAI_API_KEY|Invalid |Embedding budget)/.test(
        message,
      )
        ? message
        : 'Indexing failed. Check network and service availability.',
    )
    process.exitCode = 1
  } finally {
    await db?.end()
  }
}
