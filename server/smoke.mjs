import assert from 'node:assert/strict'
import {coachVector} from '../src/coachVector.ts'

const base='http://127.0.0.1:8080'
const health=await fetch(base+'/health')
assert.equal(health.status,200)
assert.match(await (await fetch(base)).text(), /<title>Rehearse/)
const request=vector=>fetch(base+'/api/coach',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(vector)
})
for(const [kind,topic,question,expected] of [
  ['match','product design','',/user need/],
  ['match','SQL','',/dataset/],
  ['match','Python','',/implementation/],
  ['impact','Python','How did you measure the 35% change?',/starting value/],
  ['gap','Python','What could you transfer from Excel?',/familiar tool/],
  ['team','SQL','What was your individual contribution?',/shared goal/]
]){
  const response=await request(coachVector({kind,topic,question}))
  assert.equal(response.status,200)
  assert.match((await response.json()).hint,expected)
}
for (const invalid of [[],[1,2],Array(19).fill(0),{text:'unexpected'}]){
  assert.equal((await request(invalid)).status,400)
}
assert.equal((await fetch(base+'/server/index.mjs')).status,404)
console.log('Passed UI, readiness, six vector searches, four invalid inputs and source isolation.')
