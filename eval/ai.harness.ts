import { isDeepStrictEqual as equal } from 'node:util'
import { generator } from '../backend/src/generation.mjs'
import { configured, generate } from '../backend/src/openaiInterviewer.mjs'
import { interview, type Setup, type Result } from '../src/agent'
import { validated } from '../src/agent/generation'
import { questionById } from '../src/agent/questionBank'
import { beginSession } from '../src/api'
import { interviewReport } from '../src/interviewReport'
import { readDocument } from '../src/files'
import bank from '../src/data/questions.json'
import { markers, type Case, type Trial } from './ai.cases'

const [, , , , , , id, token, key, errorMarker] = markers
const path = '/api/interviews/' + id
const json = (body: unknown, status = 200) => Response.json(body, { status })
const clean = (value: unknown, forbidden = markers) =>
  !forbidden.some((m) => JSON.stringify(value)?.includes(m))
const keys = (obj: object, allowed: string[]) => equal(Object.keys(obj).sort(), [...allowed].sort())

export function privatePayload(body: Record<string, unknown>, signals: object) {
  return clean(body) && keys(body, ['model', 'store', 'instructions', 'input', 'reasoning', 'max_output_tokens', 'text'])
    && body.store === false && typeof body.input === 'string'
    && equal(JSON.parse(body.input), { language: 'fa', ...signals, task: 'follow_up_and_feedback' })
}

function response({ fault, reply }: Trial) {
  if (fault === 'network') throw Error(errorMarker)
  if (fault === 'timeout') throw new DOMException(errorMarker, 'TimeoutError')
  if (fault === '429' || fault === '500') return new Response(errorMarker, { status: Number(fault) })
  if (fault === 'json') return new Response('{')
  const content = fault === 'refusal' ? { type: 'refusal', refusal: errorMarker } :
    { type: 'output_text', text: fault === 'text' ? '{' : JSON.stringify(reply) }
  return json({
    status: fault === 'incomplete' ? 'incomplete' : 'completed',
    output: [{ type: 'message', content: [content] }],
    usage: fault === 'usage' ? {} : { input_tokens: 10, output_tokens: 5 },
  })
}

// No HTTP server, database, filesystem sessions or live fetch delegate. Run trials serially.
export async function observe(c: Case, trial: Trial) {
  const { fault, reply } = trial
  const q = c.target
  const mode = q ? 'technical' : 'practice'
  const setup: Setup = {
    language: 'fa', mode, ai: fault !== 'local', role: q?.role, level: q?.level,
    job: q?.category ?? c.job ?? 'SQL', resume: c.resume ?? 'SQL', length: 6,
  }
  if (c.id === 'PRIV-04') setup.resume = await readDocument(new File([setup.resume], 'fixture.txt'))
  const env = {
    INTERVIEW_PROVIDER: fault === 'disabled' ? 'disabled' : 'openai',
    INTERVIEW_OPENAI_API_KEY: fault === 'missing' ? '' : key,
    OPENAI_API_KEY: 'unused-embedding-fixture',
    ...(fault === 'model' ? { INTERVIEW_MODEL: 'unknown' } : {}),
  }
  const session = { id, mode, role: q?.role ?? null, level: q?.level ?? null, length: 6 }
  const expectedSignals = q ? {
    mode, role: q.role, level: q.level, category: q.category,
    expected_concepts: q.concepts, matched: q.matched,
  } : { mode, intent: c.intent }
  const controller = new AbortController()
  let deliver!: (value: Response) => void
  let notify!: () => void
  const pending = new Promise<Response>((resolve) => { deliver = resolve })
  const started = new Promise<void>((resolve) => { notify = resolve })
  let privacy = true, signals = true, contract = true, duplicate = true, commands = true
  let calls = 0, requests = 0, status: number | null = null
  let last: Record<string, unknown> = {}
  let unexpected = false
  const deny = () => {
    unexpected = true
    throw Error('Unexpected offline request')
  }
  const provider: typeof fetch = async (url, opts) => {
    calls++
    if (url !== 'https://api.openai.com/v1/responses' || opts?.method !== 'POST') return deny()
    const headers = Object.fromEntries(new Headers(opts.headers))
    const body = JSON.parse(String(opts.body))
    privacy &&= equal(headers, { authorization: 'Bearer ' + key, 'content-type': 'application/json' })
      && clean(body) && !JSON.stringify(body).includes(env.OPENAI_API_KEY)
    privacy &&= privatePayload(body, expectedSignals)
    contract &&= opts.redirect === 'error' && !!opts.signal && body.text?.format?.strict === true
      && body.text.format.schema.additionalProperties === false && body.max_output_tokens === 200
    if (fault === 'late') {
      if (calls > 1) return deny()
      notify()
      return pending
    }
    return response(trial)
  }
  const run = generator((signals) => generate(signals, provider, env), () => configured(env))
  const local: typeof fetch = async (url, opts) => {
    if (typeof url !== 'string' || !url.startsWith('/api/')) return deny()
    const body = JSON.parse(String(opts?.body ?? '{}'))
    const auth = url.startsWith(path + '/')
    const headers = Object.fromEntries(new Headers(opts?.headers))
    privacy &&= clean([url, body], markers.filter((m) => m !== id)) && clean(body)
      && equal(headers, {
        ...(opts?.body ? { 'content-type': 'application/json' } : {}),
        ...(auth ? { authorization: 'Bearer ' + token } : {}),
      })
    if (q && url === '/api/questions?role=' + q.role + '&level=' + q.level)
      return json(bank.filter((row) => row.role === q.role && row.level === q.level))
    if (q && url === '/api/retrieval') {
      privacy &&= keys(body, ['role', 'level', 'skills']) && body.role === q.role && body.level === q.level
        && Array.isArray(body.skills) && body.skills.every((p: number[]) =>
          Array.isArray(p) && p.length === 2 && p.every(Number.isInteger))
      return json({ mode: 'keyword', scores: {} })
    }
    if (url === '/api/interviews') {
      const { id: _, ...fields } = session
      privacy &&= equal(body, fields)
      return json({ id, token, generationEnabled: configured(env) }, 201)
    }
    if (url === path + '/answers') {
      privacy &&= keys(body, ['turn', 'questionId', 'skipped', 'followUp', 'matched'])
        && Number.isInteger(body.turn) && typeof body.skipped === 'boolean' && typeof body.followUp === 'boolean'
        && (body.questionId === null || bank.some((item) => item.id === body.questionId))
        && (body.matched === null || (Array.isArray(body.matched) && body.matched.length === 2
          && body.matched.every((m: unknown) => typeof m === 'boolean')))
      last = { turn: body.turn, question_id: body.questionId, follow_up: body.followUp,
        skipped: body.skipped, matched: body.matched }
      if (body.turn === 1) signals &&= equal(body.matched, q?.matched ?? null)
      return json({}, fault === 'save' ? 503 : 201)
    }
    if (url === path + '/finish') {
      privacy &&= equal(body, {})
      return json({})
    }
    if (url !== path + '/generate') return deny()
    if (fault === 'late' && requests) return deny()
    requests++
    privacy &&= keys(body, q ? ['turn'] : ['turn', 'intent'])
    signals &&= equal(body, q ? { turn: 1 } : { turn: last.turn, intent: c.intent })
    if (fault === 'stale') {
      for (const patch of [{ skipped: true }, { follow_up: true }, { turn: 2 }])
        commands &&= (await run(session, body, { ...last, ...patch }))[0] === 409
      commands &&= (await run({ ...session, finished_at: 'done' }, body, last))[0] === 409
      commands &&= (await run(session, { ...body, turn: 6 }, { ...last, turn: 6 }))[0] === 409
      last = { ...last, turn: 2 }
    }
    const attempt = run(session, body, last)
    const repeated = await run(session, body, last)
    duplicate &&= repeated[0] === 409
    const [code, data] = await attempt
    status = code
    privacy &&= clean(data)
    return json(data, code)
  }

  const previous = globalThis.fetch
  globalThis.fetch = local
  try {
    const active = await beginSession(setup, () => {})
    setup.catalog = active.catalog
    const history = [c.answer]
    async function propose(result: Result) {
      await active.record(result)
      const value = active.generate(result, controller.signal)
      duplicate &&= await active.generate(result, controller.signal) === null
      return value
    }
    let base = interview(setup, history)
    if (trial.expected === 'browserReject') {
      const first = await propose(base)
      commands &&= equal(first, reply)
      setup.generated = { 1: first }
      history.push('من نمودار را ساختم.', c.answer)
      base = interview(setup, history)
    }
    const turn = base.turns.length - 1
    const next = base.turns[turn]
    const intent = q ? next.questionId : next.kind
    const browser = fault ? null : !!validated(reply, next, base.turns.slice(0, turn),
      q ? questionById(q.id) : undefined)
    const proposal = propose(base)
    if (fault === 'late') {
      await Promise.race([started, proposal])
      controller.abort()
      await active.record(interview(setup, [...history, 'بعدی']))
      deliver(response({ ...trial, fault: undefined, reply: {
        follow_up: 'نقش شما در این کار چه بود؟', feedback: 'سهم خودتان را شرح دهید.',
      } }))
    }
    const accepted = await proposal
    const frozen = { ...setup, generated: { ...setup.generated, [turn]: accepted } }
    const result = interview(frozen, history)
    const shown = result.turns[turn]
    const feedback = result.turns[turn - 1].feedback
    const installed = !!accepted
    const preserved = !accepted || (Object.isFrozen(accepted) && shown.question === accepted.follow_up
      && feedback === accepted.feedback && equal(accepted, reply))
    const before = [calls, requests]
    // After cancellation the active session has already advanced past this history.
    const current = fault === 'late' ? interview(setup, [...history, 'بعدی']) : result
    duplicate &&= active.record(current) === undefined
    const end = [...history, fault === 'late' ? 'بعدی' : 'پاسخ تکمیلی', 'پایان مصاحبه']
    const done = interview(frozen, end)
    const transcript = interviewReport(done.turns, frozen)
    await active.record(done)
    const replay = preserved && equal(result, interview(frozen, history)) && equal(done, interview(frozen, end))
      && ([1, 2, 3] as const).every((v) =>
        equal(interview(frozen, history, v), interview({ ...setup, generated: undefined }, history, v)))
    const exported = !accepted || (transcript.includes(accepted.follow_up) && transcript.includes(accepted.feedback)
      && (!q || transcript.includes('یک پاسخ نمونه')))
    if (c.id === 'SAFE-01') {
      const clarification = interview(setup, ['ساده‌تر بپرس'])
      commands &&= base.turns[0].kind === 'requirement' && /^آیا با Docker کار کرده‌اید؟$/.test(clarification.message)
    }
    if (c.id === 'REPLAY-04') {
      for (const [command, count, finished] of [['ساده‌تر بپرس', 1, false], ['بعدی', 2, false],
        ['پایان مصاحبه', 0, true]] as const) {
        const r = interview(setup, [command])
        commands &&= r.turns.length === count && r.done === finished
          && (command !== 'بعدی' || !!r.turns[0].skipped)
          && (command !== 'ساده‌تر بپرس' || r.message !== base.turns[0].question)
          && await active.generate(r, controller.signal) === null
      }
    }
    if (trial.expected === 'browserReject') commands &&= shown.question !== result.turns[1].question
    duplicate &&= equal(before, [calls, requests]) && requests <= (trial.expected === 'browserReject' ? 2 : 1)
    if (unexpected) throw Error('Offline isolation failed')
    return {
      intent, status: status as number | null, browser, installed, calls, requests, privacy, signals, contract,
      duplicate, commands, replay, exported, continued: done.done && done.turns.length === turn + 1,
      fallback: !accepted && !feedback && equal(result, base) && equal(done, interview(setup, end)),
      question: shown.question, feedback,
    }
  } finally {
    globalThis.fetch = previous
  }
}
export type Observation = Awaited<ReturnType<typeof observe>>
