import assert from 'node:assert/strict'
import { coachVector } from '../src/coachVector.ts'

const base = 'http://127.0.0.1:8080'
const health = await fetch(base + '/health')
assert.equal(health.status, 200)
assert.match(await (await fetch(base)).text(), /<title>ریهرس/)
const request = (vector) =>
  fetch(base + '/api/coach', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(vector),
  })
for (const [kind, topic, question, expected] of [
  ['match', 'پژوهش کاربر', '', /نیاز کاربر/],
  ['match', 'SQL', '', /داده/],
  ['match', 'Python', '', /تصمیم‌های فنی/],
  ['impact', 'Python', 'تغییر ۳۵٪ را چطور اندازه گرفتید؟', /مقدار اولیه/],
  ['gap', 'Python', 'چه چیزی از تجربهٔ کار با Excel به یادگیری Python کمک می‌کند؟', /ابزار قبلی/],
  ['team', 'SQL', 'نقش خودتان چه بود؟', /هدف مشترک/],
]) {
  const response = await request(coachVector({ kind, topic, question }))
  assert.equal(response.status, 200)
  assert.match((await response.json()).hint, expected)
}
for (const invalid of [[], [1, 2], Array(19).fill(0), { text: 'unexpected' }]) {
  assert.equal((await request(invalid)).status, 400)
}
assert.equal((await fetch(base + '/server/index.mjs')).status, 404)
console.log('Passed UI, readiness, six vector searches, four invalid inputs and source isolation.')

const api = async (path) => {
  const response = await fetch(base + '/api/' + path)
  assert.equal(response.status, 200)
  return response.json()
}
assert.equal((await api('health')).ready, true)
assert.equal((await api('roles')).length, 20)
assert.equal((await api('questions')).length, 500)
assert.ok((await api('skills')).includes('React.memo'))
assert.equal((await api('questions?role=react&level=mid&skill=React.memo'))[0].id, 'react-10')
assert.equal((await api('questions/react-10')).category, 'React.memo')
console.log('Passed PostgreSQL readiness and catalog checks.')

const search = (body) =>
  fetch(base + '/api/retrieval', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
const input = { role: 'frontend', level: 'junior', skills: [[0, 2]] }
assert.equal((await search({ ...input, resume: 'synthetic' })).status, 400)
const { mode, scores } = await (await search(input)).json()
assert.ok(mode === 'semantic' || mode === 'keyword')
assert.equal(Object.keys(scores).length, mode === 'semantic' ? 8 : 0)
console.log('Passed retrieval privacy and response checks.', mode)

// Only create an eligible synthetic answer with generation disabled.
const post = (path, body, token) => fetch(base + '/api/interviews' + path, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
  body: JSON.stringify(body),
})
const { id, token, generationEnabled } = await (await post('', { mode: 'practice', role: null, level: null, length: 4 })).json()
const path = '/' + id + '/generate'
assert.equal((await post(path, { turn: 1, intent: 'team' })).status, 404)
assert.equal((await post(path, { turn: 1, answer: 'synthetic' }, token)).status, 400)
assert.equal((await post(path, { turn: 1, intent: 'team' }, token)).status, 409)
if (generationEnabled === false) {
  assert.equal((await post('/' + id + '/answers', {
    turn: 1, questionId: null, followUp: false, skipped: false, matched: null,
  }, token)).status, 201)
  assert.equal((await post(path, { turn: 1, intent: 'team' }, token)).status, 503)
}
assert.equal((await post('/' + id + '/finish', {}, token)).status, 200)
console.log('Generation authentication, field restrictions and eligibility passed.')
