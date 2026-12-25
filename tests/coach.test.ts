import test from 'node:test'
import assert from 'node:assert/strict'
import { coachVector } from '../src/coachVector'
import { interview } from '../src/agent'

const setup = { job: 'Product Designer', resume: 'Product Designer', length: 6 }
test('A team result and an individual result retrieve different coaching features', () => {
  const team = interview(setup, [
    'We launched a new sign-up flow and increased conversion by 20%.',
  ]).turns.at(-1)!
  const impact = interview(setup, [
    'I changed the sign-up flow and improved conversion by 20%.',
  ]).turns.at(-1)!
  assert.equal(team.kind, 'team')
  assert.equal(impact.kind, 'impact')
  assert.notDeepEqual(coachVector(team), coachVector(impact))
})
test('The encoder projects a question to fixed numeric features only', () => {
  const turn = { kind: 'match', topic: 'Figma', question: 'Show me an example.', answer: 'private text' }
  const v = coachVector(turn)
  assert.equal(v.length, 19)
  assert.ok(v.every((n) => [0, 1, 2].includes(n)))
  assert.deepEqual(v, coachVector({ ...turn, question: 'Another example from a project' }))
})
test('Persian retrieval cues map to the original numeric coordinates', () => {
  const vector = (kind: string, topic: string, question = '') => coachVector({ kind, topic, question })
  assert.deepEqual(vector('match', 'پژوهش کاربر'), vector('match', 'Figma'))
  assert.deepEqual(
    vector('impact', 'SQL', 'تغییر ۳۰٪ را چطور سنجیدید؟'),
    vector('impact', 'SQL', 'measure'),
  )
  assert.deepEqual(vector('gap', 'Python', 'به یادگیری'), vector('gap', 'Python', 'transfer'))
})
