import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { persianCases } from '../eval/cases.fa'
import { decisionsFa } from '../eval/decisions.fa'
import { interview } from '../src/agent'
import { requirementsFa, evidenceFa } from '../src/agent/topics'
import { normalize } from '../src/lib/persian'
import { fa } from '../src/i18n/fa'

test('Persian evaluation conditions and published replies are reproducible', () => {
  const published = JSON.parse(readFileSync('eval/results.fa.json', 'utf8'))
  assert.ok(persianCases.length >= 20)
  assert.equal(persianCases.length, published.length)
  assert.equal(
    new Set(persianCases.map((c) => JSON.stringify([c.setup, c.answers]))).size,
    persianCases.length,
  )
  for (const [i, { check, ...c }] of persianCases.entries()) {
    const runs = ([1, 2, 3] as const).map((version) => {
      const reply = interview(c.setup, c.answers, version).message
      return { version, reply, pass: check.test(reply) }
    })
    assert.ok(decisionsFa[i])
    assert.deepEqual(published[i], {
      id: i + 1,
      ...c,
      pattern: check.toString(),
      runs,
      decision: decisionsFa[i],
    })
    assert.ok(runs[2].pass, c.title)
  }
})
test('Persian normalization is limited to matching, including decimal percentages', () => {
  assert.equal(normalize('كار تيمي ۳۵٫٢٪'), 'کار تیمی 35.2%')
  const answer = 'با هم ۳۰٪ بهبود ایجاد کردیم.'
  const r = interview({ ...fa.sample, length: 4 }, [answer])
  assert.equal(r.turns[0].answer, answer)
  assert.equal(r.turns[1].kind, 'team')
})
test('Persian and English skills work together in a mixed résumé', () => {
  assert.deepEqual(requirementsFa(fa.sample.job).slice(0, 3), [
    'پژوهش کاربر',
    'Figma',
    'آزمون کاربردپذیری',
  ])
  assert.equal(evidenceFa('جاوااسکریپت', 'Java'), 'requirement')
  assert.equal(evidenceFa('هرگز از پایتون استفاده نکردم ولی با فیگما کار کرده‌ام.', 'Python'), 'gap')
  assert.equal(evidenceFa('هرگز از پایتون استفاده نکردم ولی با فیگما کار کرده‌ام.', 'Figma'), 'match')
})
test('Persian rephrasing saves a turn, skipping advances and stopping closes', () => {
  const setup = { ...fa.sample, length: 4 }
  const r = interview(setup, ['ساده‌تر بپرس', 'بعدی', 'پایان مصاحبه'])
  assert.equal(r.turns.length, 1)
  assert.equal(r.done, true)
  assert.equal(r.turns[0].skipped, true)
  assert.match(r.turns[0].question, /ساده‌تر/)
})
