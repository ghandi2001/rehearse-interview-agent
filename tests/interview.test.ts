import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { interview, type Version } from '../src/agent'
import { requirements, evidence } from '../src/agent/topics'
import { classify } from '../src/agent/classifier'
import { cases } from '../eval/cases'
import { decisions } from '../eval/decisions'

const setup = { job: 'Analytics engineer with SQL and Python', resume: 'Built SQL reports', length: 4 }

test('published evidence agrees with all three versions', () => {
  const results = JSON.parse(readFileSync('eval/results.json', 'utf8'))
  assert.ok(cases.length >= 20)
  assert.equal(new Set(cases.map((c) => JSON.stringify([c.setup, c.answers]))).size, cases.length)
  assert.equal(cases.length, results.length)
  cases.forEach(({ check, ...c }, i) => {
    const runs = ([1, 2, 3] as Version[]).map((version) => {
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
