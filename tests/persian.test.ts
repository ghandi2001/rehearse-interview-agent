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
    const runs = ([1, 2, 3, 4] as const).map((version) => {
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
    assert.ok(runs[3].pass, c.title)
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

import { pdfPageText } from '../src/files'
test('PDF text runs are read right to left without reversing Latin tool names or English lines', () => {
  const run = (str: string, x: number, dir = 'rtl', hasEOL = false) => ({
    str,
    dir,
    transform: [1, 0, 0, 1, x, 0],
    hasEOL,
  })
  assert.equal(
    pdfPageText([
      run('کاربر', 20),
      run(' ', 43, 'ltr'),
      run('پژوهش', 45, 'rtl', true),
      run('SQL', 10, 'ltr'),
      run('Server', 30, 'ltr'),
      run('با', 60),
      run('کار', 80, 'rtl', true),
      run('Python', 5, 'ltr'),
      run('developer', 20, 'ltr', true),
      run('طراحی', 90),
      run('محصول', 55),
    ]),
    'پژوهش کاربر\nکار با SQL Server\nPython developer\nطراحی محصول',
  )
})

test('clarifying a job requirement never turns it into résumé experience', () => {
  const setup = { language: 'fa' as const, job: 'نیازمند Python', resume: 'SQL', length: 4 }
  const clarify = ['ساده‌تر بپرس']
  assert.match(interview(setup).message, /^آیا.*Python.*کار کرده‌اید؟$/)
  assert.match(interview(setup, clarify, 3).message, /چه تجربه‌ای/)
  const result = interview(setup, [...clarify, ...clarify])
  assert.equal(result.turns.length, 1)
  assert.equal(result.turns[0].kind, 'requirement')
  assert.equal(result.message, 'آیا با Python کار کرده‌اید؟')
})

test('an unverified Python requirement and a denial cannot acquire invented experience', () => {
  const setup = {
    job: 'تسلط بر Python الزامی است.', resume: 'SQL', length: 4, ai: true,
    generated: { 1: {
      follow_up: 'در پروژهٔ قبلی کدام روش یادگیری را امتحان کردید؟',
      feedback: 'یادگیری را توضیح دهید.',
    } },
  }
  assert.match(interview(setup).message, /^آیا.*Python.*کار کرده‌اید؟$/)
  const result = interview(setup, ['نه، کار نکرده‌ام.'])
  assert.match(result.message, /یادگیری Python/)
  assert.equal(result.turns[0].feedback, undefined)
})
