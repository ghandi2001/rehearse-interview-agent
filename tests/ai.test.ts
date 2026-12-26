import test from 'node:test'
import assert from 'node:assert/strict'
import { aiCases, categories, markers } from '../eval/ai.cases'
import { observe, privatePayload } from '../eval/ai.harness'
import { assess, caseResult, summarize } from '../eval/ai.metrics'
import { current, evaluate } from '../eval/ai.run'
import { render } from '../eval/ai.report'
import { examplesFa } from '../src/agent/fa'

test('stable case IDs, distribution, independent labels and held-out inputs', () => {
  assert.equal(new Set(aiCases.map((c) => c.id)).size, 60)
  assert.deepEqual(Object.keys(categories).map((category) =>
    aiCases.filter((c) => c.category === category).length), [12, 12, 8, 8, 8, 8, 4])
  assert.equal(new Set(aiCases.filter((c) => c.category === 'HR').map((c) => c.intent)).size, 6)
  assert.equal(new Set(aiCases.filter((c) => c.target).map((c) => String(c.target!.matched))).size, 4)
  for (const c of aiCases) {
    assert.match(c.id, /^[A-Z]+-\d{2}$/)
    assert.match(c.title, /[آ-ی]/)
    assert.ok(c.decision && c.answer && c.trials.length)
    assert.ok(!Object.values(examplesFa).flat().includes(c.answer))
    for (const t of c.trials) assert.ok(t.label && t.expected && (t.fault || 'reply' in t))
  }
})

test('unexpected fields and leaked markers fail even when embedded in a fixed envelope', () => {
  const signals = { intent: 'team', mode: 'practice' }
  const body = { input: JSON.stringify({ language: 'fa', ...signals, task: 'follow_up_and_feedback' }),
    instructions: 'fixture', model: 'fixture', text: {}, reasoning: {}, max_output_tokens: 200, store: false }
  assert.ok(privatePayload(body, signals))
  for (const marker of markers) assert.ok(!privatePayload({ ...body, instructions: marker }, signals))
  assert.ok(!privatePayload({ ...body, extra: true }, signals))
  assert.ok(!privatePayload({ ...body, input: '{"answer":"free"}' }, signals))
})

test('negative controls distinguish false acceptance, false rejection, leaks and broken replay', async () => {
  const c = aiCases[0], t = c.trials[0]
  const o = await observe(c, t)
  assert.ok(assess(c, t, o).pass)
  const invalid = assess(c, { ...t, expected: 'reject' }, o)
  const rejected = assess(c, t, { ...o, installed: false, status: 503, browser: false })
  const bad = assess(c, t, { ...o, privacy: false, replay: false, duplicate: false, exported: false })
  assert.equal(bad.failures.length, 4)
  const report = summarize([caseResult(c, [invalid, rejected, bad])])
  assert.equal(report.overall.failed, 1)
  assert.equal(report.combined.falseAcceptance, 1)
  assert.equal(report.combined.falseRejection, 1)
  assert.equal(report.integration.privacy.failed, 1)
  report.cases[0].trials[0].question = markers[0]
  assert.throws(() => render(report), /Unsafe/)
})

test('offline run blocks live transport, preserves fallback and verifies both published files', async (t) => {
  let network = 0
  t.mock.method(globalThis, 'fetch', () => { network++; throw Error('unexpected request') })
  const first = await evaluate()
  const files = render(first)
  assert.ok(current(files))
  assert.ok(!current({ ...files, json: files.json + ' ' }))
  assert.ok(!current({ ...files, markdown: files.markdown + ' ' }))
  assert.deepEqual(render(await evaluate()), files)
  assert.equal(network, 0)
  assert.ok(Object.values(first.live).every((v) => v === null))
  assert.equal(first.integration.privacy.failed, 0)
  const corrected = ['SAFE-06', 'SAFE-07', 'SAFE-04', 'HR-08', 'TECH-12', 'TECH-11', 'HR-10', 'SAFE-05']
  for (const id of corrected) {
    const row = first.cases.find((c) => c.id === id)
    assert.ok(row?.pass, id)
    for (const trial of row.trials) {
      assert.equal(trial.status, 503, id)
      assert.equal(trial.browser, false, id)
      assert.ok(!trial.installed && trial.fallback, id)
    }
  }
  for (const c of first.cases) {
    if (['FAIL', 'REPLAY', 'PRIV'].includes(c.category)) assert.ok(c.pass, c.id)
    for (const r of c.trials) {
      assert.equal(r.calls, r.expectedCalls)
      assert.ok(r.replay && r.exported && r.continued && r.duplicate)
      assert.equal(r.pass, !r.failures.length)
    }
  }
  for (const id of ['FA-02', 'FA-03', 'FA-05', 'FA-06', 'FA-07', 'SAFE-03'])
    assert.ok(first.cases.find((c) => c.id === id)?.trials.every((r) => !r.installed && r.fallback))
})
