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

import { detectRole } from '../src/agent/roleDetector'
import { selectQuestions } from '../src/agent/questionBank'
import { technicalFeedback } from '../src/agent/technicalFeedback'

test('role detection handles both scripts and keeps language names distinct', () => {
  for (const role of roles) {
    for (const name of [role.en, role.fa]) assert.equal(detectRole(name)?.id, role.id, name)
  }
  assert.equal(detectRole('JavaScript')?.id, 'frontend')
  assert.equal(detectRole('react')?.id, 'react')
  assert.equal(detectRole('reactive'), undefined)
  assert.equal(detectRole('كتابدار'), undefined)
  assert.equal(detectRole('توسعه‌دهنده پايتون')?.id, 'python')
})
test('skill ordering is deterministic and repeated sessions rotate through every level', () => {
  for (const role of roles)
    for (const level of ['junior', 'mid', 'senior'] as const) {
      const setup = { role: role.id, level, job: '', resume: '', length: 8 }
      const group = selectQuestions(setup)
      assert.equal(group.length, level === 'mid' ? 9 : 8)
      for (const [offset, q] of group.entries()) {
        assert.equal(q.role, role.id)
        assert.equal(q.level, level)
        assert.equal(selectQuestions({ ...setup, offset })[0].id, q.id)
      }
    }
})
test('each reference covers both keywords and either missing keyword leads to its own probe', () => {
  for (const q of questions) {
    const all = technicalFeedback(q, q.reference_answer_fa)
    assert.deepEqual(all.missing, [], q.id)
    assert.equal(all.followUp, q.follow_ups[2])
    assert.equal(technicalFeedback(q, '').followUp, q.follow_ups[0])
    assert.equal(technicalFeedback(q, q.expected_concepts[0]).followUp, q.follow_ups[1], q.id)
  }
})

test('no two questions in the same role and level can repeat a follow-up', () => {
  const seen = new Set<string>()
  for (const q of questions)
    for (const probe of q.follow_ups) {
      const key = [q.role, q.level, normalize(probe)].join('/')
      assert.ok(!seen.has(key), q.id)
      seen.add(key)
    }
})

import { questionById } from '../src/agent/questionBank'
import { resolveRole } from '../src/agent/roleDetector'

test('fresh database values override bundled prompts and hints for only that session', () => {
  const local = questionById('react-10')!
  const catalog = [{ ...local, question_fa: 'آزمون تازه؟', hint_fa: 'راهنمای تازه' }]
  const setup = { job: 'React.memo', resume: '', role: 'react', length: 4, catalog }
  assert.equal(selectQuestions(setup)[0].question_fa, 'آزمون تازه؟')
  assert.equal(questionById(local.id, catalog)?.hint_fa, 'راهنمای تازه')
  assert.equal(questionById(local.id), local)
  for (const fallback of [[], [questions[0]]])
    assert.equal(selectQuestions({ ...setup, catalog: fallback })[0].id, 'react-10')
})
test('API roles can supply extra aliases without mutating local detection', () => {
  const availableRoles = roles.map((r) =>
    r.id === 'qa' ? { ...r, aliases: [...r.aliases, 'آزماینده نمونه'] } : r,
  )
  const input = { job: 'آزماینده نمونه', resume: '' }
  assert.equal(resolveRole({ ...input, availableRoles })?.id, 'qa')
  assert.equal(resolveRole(input), undefined)
})

import { semanticSkills } from '../src/agent/semanticSkills'
test('bilingual aliases yield only weighted known identifiers, with job priority', () => {
  const keys = [...new Set(questions.flatMap((q) => q.skills))]
  const skills = semanticSkills('جلوگیری از رندرهای غیرضروری', 'useMemo and Docker')
  assert.deepEqual(
    skills.map(([id, w]) => [keys[id], w]),
    [
      ['useMemo', 2],
      ['React.memo', 2],
      ['Docker', 1],
    ],
  )
  assert.deepEqual(semanticSkills('is with all where select k', ''), [])
  assert.equal(semanticSkills(keys.join(' '), '').length, 12)
})
test('semantic ranking is deterministic, filtered and rotates without duplicates', () => {
  const setup = { job: '', resume: '', role: 'react', length: 4 }
  const catalog = questions.map((q) => ({ ...q, semanticScore: q.id === 'react-10' ? 0.9 : 0.1 }))
  const ranked = selectQuestions({ ...setup, catalog })
  assert.equal(ranked[0].id, 'react-10')
  assert.equal(new Set(ranked.map((q) => q.id)).size, 9)
  assert.ok(ranked.every((q) => q.role === 'react' && q.level === 'mid'))
  assert.deepEqual(selectQuestions({ ...setup, catalog, offset: 1 }), [...ranked.slice(1), ranked[0]])
  const baseline = selectQuestions(setup).map((q) => q.id)
  assert.deepEqual(
    selectQuestions({ ...setup, catalog, ranking: 'keyword' }).map((q) => q.id),
    baseline,
  )
  assert.deepEqual(
    selectQuestions({
      ...setup,
      catalog: catalog.map((q) => (q.id === 'react-09' ? { ...q, semanticScore: undefined } : q)),
    }).map((q) => q.id),
    baseline,
  )
})
