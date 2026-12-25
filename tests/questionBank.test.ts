import test from 'node:test'
import assert from 'node:assert/strict'
import roles from '../src/data/roles.json'
import questions from '../src/data/questions.json'
import sources from '../src/data/sources.json'
import { normalize } from '../src/lib/persian'

test('each role has eight junior, nine intermediate and eight senior prompts', () => {
  assert.equal(new Set(roles.map((r) => r.id)).size, 20)
  assert.equal(questions.length, 500)
  for (const role of roles) {
    const group = questions.filter((q) => q.role === role.id)
    assert.deepEqual(
      ['junior', 'mid', 'senior'].map((level) => group.filter((q) => q.level === level).length),
      [8, 9, 8],
      role.id,
    )
  }
})
test('bilingual prompts, concepts, coaching and attribution are complete', () => {
  for (const key of ['id', 'question_fa', 'question_en'] as const) {
    assert.equal(new Set(questions.map((q) => normalize(q[key]))).size, 500, key)
  }
  for (const q of questions) {
    assert.match(q.question_fa, /[آ-ی].+؟$/)
    assert.match(q.question_en, /[A-Za-z].+\?$/)
    assert.ok(q.hint_fa && q.skills.includes(q.category))
    assert.equal(new Set(q.expected_concepts).size, 2)
    assert.equal(new Set(q.follow_ups).size, 3)
    for (const term of q.expected_concepts) assert.ok(q.reference_answer_fa.includes(term), q.id)
    const { dataset, row } = q.source
    assert.ok(Object.hasOwn(sources, dataset))
    if (dataset === 'interviewforge' || dataset === 'landthelab')
      assert.ok(row && row >= 1 && row <= sources[dataset].rows)
    else assert.equal(row, undefined)
    if (dataset === 'landthelab') {
      assert.match(q.source.url!, /^https:\/\//)
      assert.ok(['High', 'Very high'].includes(q.reported_frequency!))
    } else assert.equal(q.reported_frequency, null)
  }
})
