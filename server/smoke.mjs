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
