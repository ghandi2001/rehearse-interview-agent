import test from 'node:test'
import assert from 'node:assert/strict'
import { aiReport, aiRows, categoryName, portion } from '../src/aiEvaluation'
import { readFileSync } from 'node:fs'

test('status, category and normalized search agree with published counts and case details', () => {
  const { overall, byCategory } = aiReport
  assert.equal(aiRows('', 'all', 'all').length, overall.total)
  assert.equal(aiRows('', 'all', 'passed').length, overall.passed)
  assert.equal(aiRows('', 'all', 'failed').length, overall.failed)
  const log = readFileSync('eval/AI.md', 'utf8')
  for (const c of byCategory) {
    assert.equal(categoryName(c.id), c.title)
    assert.equal(aiRows('', c.id, 'passed').length, c.passed)
    const rows = aiRows('', c.id, 'failed')
    assert.equal(rows.length, c.failed)
    for (const row of rows) {
      assert.ok(log.includes(row.id + ' — ' + row.title))
      assert.ok(row.trials.some((r) => r.failures.length && r.failures.every((f) => log.includes(f))))
    }
  }
  assert.equal(aiRows('hr-۰۱', 'HR', 'all')[0].id, 'HR-01')
  assert.ok(aiRows('قيـمت', 'TECH', 'all').some((r) => r.id === 'TECH-11'))
  assert.equal(aiRows('hr-۰۱', 'TECH', 'all').length, 0)
})
test('controlled failure stays inspectable even with a fully passing published report', () => {
  const fake = { ...aiReport.cases[0], pass: false, title: 'آزمون مصنوعی' }
  assert.deepEqual(aiRows('مصنوعی', 'all', 'failed', [fake]), [fake])
  assert.equal(portion({ passed: 1, total: 2 }), '۱ از ۲')
})
