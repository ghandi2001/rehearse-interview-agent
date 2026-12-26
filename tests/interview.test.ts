import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { interview, type Version } from '../src/agent'
import { requirements, evidence } from '../src/agent/topics'
import { classify } from '../src/agent/classifier'
import { cases } from '../eval/cases'
import { decisions } from '../eval/decisions'

const setup = { job: 'Analytics engineer with SQL and Python', resume: 'Built SQL reports', length: 4 }

test('published evidence agrees with all four versions', () => {
  const results = JSON.parse(readFileSync('eval/results.json', 'utf8'))
  assert.ok(cases.length >= 20)
  assert.equal(new Set(cases.map((c) => JSON.stringify([c.setup, c.answers]))).size, cases.length)
  assert.equal(cases.length, results.length)
  cases.forEach(({ check, ...c }, i) => {
    const runs = ([1, 2, 3, 4] as Version[]).map((version) => {
      const reply = interview(c.setup, c.answers, version).message
      return { version, reply, pass: check.test(reply) }
    })
    assert.deepEqual(results[i], {
      id: i + 1,
      ...c,
      pattern: check.toString(),
      runs,
      decision: decisions[i],
    })
    assert.ok(decisions[i].length > 0)
  })
})
test('current version meets the reviewed conditions', () => {
  for (const c of cases) assert.match(interview(c.setup, c.answers).message, c.check, c.title)
})
test('historical versions keep the same clarification as before version four', () => {
  const input = { ...setup, language: 'fa' as const, job: 'Python' }
  const history = ['ساده‌تر بپرس']
  assert.match(interview(input, history, 3).message, /چه تجربه‌ای/)
  assert.match(interview(input, history, 4).message, /^آیا با Python/)
})

test('matches punctuation and keeps the longest phrase', () => {
  assert.deepEqual(requirements('C++, C#, user research, and C++.'), ['C++', 'C#', 'user research'])
  assert.equal(evidence('I used JavaScript', 'Java'), 'requirement')
})
test('learned classifier works independently of policy overrides', () => {
  assert.equal(classify('Our team delivered a dashboard.'), 'team')
  assert.equal(classify('I created a report.'), 'action')
  assert.equal(classify('The deployment failed.'), 'obstacle')
})
test('a clarification consumes no question and a skip does', () => {
  const result = interview(setup, ['rephrase', 'skip', 'yes'])
  assert.equal(result.turns.length, 3)
  assert.equal(result.turns[0].skipped, true)
  assert.deepEqual(
    result.turns.map((t) => t.topic),
    ['SQL', 'Python', 'Python'],
  )
  assert.ok(result.turns[2].followUp)
})
test('the transcript closes at the limit and ignores subsequent answers', () => {
  const answers = ['We built a pipeline.', 'I led the work.', 'No.', 'I would take a class.']
  const result = interview(setup, answers)
  assert.ok(result.done)
  assert.deepEqual(
    result.turns.map((t) => t.answer),
    answers,
  )
  assert.deepEqual(interview(setup, [...answers, 'extra']), result)
})
test('commands cannot be triggered by an ordinary sentence', () => {
  assert.equal(interview(setup, ['I had to stop a rollout.']).done, false)
  const end = interview(setup, ['Yes', 'stop'])
  assert.equal(end.done, true)
  assert.equal(end.turns.length, 1)
})

test('an English résumé can be used in a Persian session without changing English replay', () => {
  const english = interview(setup)
  const persian = interview({ ...setup, language: 'fa' })
  assert.match(persian.message, /رزومه.*SQL/)
  assert.match(english.message, /résumé mentions SQL/)
  assert.deepEqual(interview(setup), english)
})

import { technicalCases } from '../eval/technical.cases'
import { technicalDecisions } from '../eval/technical.decisions'
import technicalResults from '../eval/technical.results.json'

test('technical evaluation records reproduce the selected question and probe', () => {
  assert.equal(technicalCases.length, technicalResults.length)
  technicalCases.forEach(({ setup, answers, check, expected, follow }, i) => {
    const reply = interview(setup, answers)
    const turn = reply.turns.at(-1)!
    assert.equal(turn.questionId, expected)
    assert.equal(!!turn.followUp, follow)
    assert.match(reply.message, check)
    const published = technicalResults[i]
    assert.deepEqual(published.setup, setup)
    assert.deepEqual(published.answers, answers)
    assert.equal(published.decision, technicalDecisions[i])
    assert.equal(published.runs[2].reply, reply.message)
    assert.ok(published.runs.every((r) => r.pass))
  })
})

test('technical session accepts optional documents, handles commands and respects the turn limit', () => {
  const setup = {
    mode: 'technical' as const,
    role: 'react',
    level: 'junior' as const,
    job: '',
    resume: '',
    length: 8,
  }
  assert.equal(interview({ ...setup, role: undefined }).turns.length, 0)
  const skipped = interview(setup, Array(8).fill('بعدی'))
  assert.ok(skipped.done)
  assert.equal(new Set(skipped.turns.map((t) => t.questionId)).size, 8)
  const history = ['مثال', 'ساده‌تر بپرس', 'بعدی', 'ساده‌تر بپرس']
  const { turns } = interview(setup, history)
  assert.equal(turns.length, 3)
  assert.ok(turns[1].followUp && turns[1].skipped)
  assert.notEqual(turns[0].questionId, turns[2].questionId)
  const stopped = interview(setup, [...history, 'پایان مصاحبه'])
  assert.ok(stopped.done)
  assert.deepEqual(stopped.turns, turns.slice(0, 2))
})

import { beginSession, sessionFields, progressFields } from '../src/api'
import { selectQuestions } from '../src/agent/questionBank'
const privateSetup = {
  mode: 'technical' as const,
  role: 'react',
  job: 'React.memo private description',
  resume: 'private résumé',
  length: 4,
}
test('progress requests contain only structural fields and two concept flags', () => {
  assert.deepEqual(sessionFields(privateSetup), {
    mode: 'technical',
    role: 'react',
    level: 'mid',
    length: 4,
  })
  const turn = interview(privateSetup, ['مرجع خصوصی']).turns[0]
  assert.deepEqual(progressFields(turn, 1), {
    turn: 1,
    questionId: 'react-10',
    skipped: false,
    followUp: false,
    matched: [true, false],
  })
  assert.equal(progressFields({ ...turn, skipped: true }, 1).matched, null)
  assert.equal(progressFields(interview(setup, ['private']).turns[0], 1).matched, null)
})

test('queued writes respect skip, clarification and completion and never send the transcript', async (t) => {
  const sent: { url: string; body?: string }[] = []
  const statuses: string[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, opts: RequestInit) => {
    sent.push({ url, body: opts.body as string })
    if (url.includes('questions?')) return Response.json(selectQuestions(privateSetup))
    if (url === '/api/interviews') return Response.json({ id: 'session', token: 'example' })
    return Response.json({})
  })
  const session = await beginSession(privateSetup, (s) => statuses.push(s))
  const inputs = ['ساده‌تر بپرس', 'private answer', 'بعدی', 'بعدی', 'پایان مصاحبه']
  await Promise.all(
    inputs.map((_, i) => session.record(interview(privateSetup, inputs.slice(0, i + 1)))),
  )
  assert.equal(sent.filter((s) => s.url.endsWith('/answers')).length, 3)
  assert.equal(sent.at(-1)?.url, '/api/interviews/session/finish')
  assert.doesNotMatch(JSON.stringify(sent), /private|پایان مصاحبه|بعدی|React\.memo/)
  assert.equal(statuses.at(-1), 'saved')
})
test('a failed store leaves local replay usable and stops subsequent writes', async (t) => {
  let requests = 0
  const states: string[] = []
  t.mock.method(globalThis, 'fetch', async () => {
    requests++
    return requests === 1
      ? Response.json({ id: 'session', token: 'example' })
      : new Response(null, { status: 503 })
  })
  const session = await beginSession(setup, (s) => states.push(s))
  await session.record(interview(setup, ['yes']))
  const final = interview(setup, ['yes', 'no', 'skip', 'skip'])
  await session.record(final)
  assert.ok(final.done)
  assert.equal(requests, 2)
  assert.equal(states.at(-1), 'offline')
})

test('one private retrieval request fixes the order for replay, including skips', async (t) => {
  const input = { ...privateSetup, job: 'جلوگیری از رندرهای غیرضروری' }
  const rows = selectQuestions(input)
  let searches = 0
  t.mock.method(globalThis, 'fetch', async (url: string, opts: RequestInit) => {
    if (url.includes('questions?')) return Response.json(rows)
    if (url === '/api/retrieval') {
      searches++
      const body = JSON.parse(String(opts.body))
      assert.deepEqual(Object.keys(body).sort(), ['level', 'role', 'skills'])
      assert.ok(body.skills.flat().every(Number.isInteger))
      return Response.json({
        mode: 'semantic',
        scores: Object.fromEntries(rows.map((q) => [q.id, q.id === 'react-10' ? 0.9 : 0.1])),
      })
    }
    return Response.json({ id: 'session', token: 'example' })
  })
  const { catalog } = await beginSession(input, () => {})
  const result = interview({ ...input, catalog }, ['بعدی'])
  assert.equal(result.turns[0].questionId, 'react-10')
  assert.notEqual(result.turns[1].questionId, 'react-10')
  assert.deepEqual(interview({ ...input, catalog }, ['بعدی']), result)
  assert.equal(searches, 1)
})
test('a search outage does not block the database interview', async (t) => {
  const rows = selectQuestions(privateSetup)
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url.includes('questions?')) return Response.json(rows)
    if (url === '/api/retrieval') throw Error('offline')
    return Response.json({ id: 'session', token: 'example' })
  })
  const { catalog } = await beginSession(privateSetup, () => {})
  assert.deepEqual(catalog, rows)
})

test('frozen follow-ups keep clarification, skip and stop in the same history', () => {
  const fixture = cases.find((c) => c.setup.generated && c.setup.mode !== 'technical')!
  const { setup, answers } = fixture
  const history = [...answers, 'ساده‌تر بپرس']
  const clarified = interview(setup, history)
  assert.equal(clarified.turns.length, 2)
  assert.match(clarified.message, /ساده‌تر/)
  const done = interview(setup, [...history, 'بعدی', 'پایان مصاحبه'])
  assert.equal(done.turns.length, 2)
  assert.equal(done.turns[1].question, clarified.message)
  assert.equal(done.turns[1].skipped, true)
  assert.equal(done.turns[0].feedback, setup.generated![1]?.feedback)
})
