import {coachVector} from '../src/coachVector.ts'

// Hand-authored practice material only. IDs are stable across app restarts.
const library = [
  [1,'general','','Pick a short story that connects a past responsibility to the role. Explain your decision and how it turned out.'],
  [2,'match','','Choose one project and name the problem you solved. Focus on the part you handled yourself.'],
  [3,'match','Python','Describe the input, one implementation choice and the check that convinced you the solution worked.'],
  [4,'match','SQL','Name the business question and the dataset. Describe how you checked the numbers before sharing your findings.'],
  [5,'match','Figma','Start with a user need. Explain one choice in your design and the feedback that made you change it.'],
  [6,'match','customer','Describe what the customer wanted, how you uncovered the need and what happened after you acted.'],
  [7,'match','leadership','Identify the decision you owned and how you got the people involved to agree on a next step.'],
  [8,'requirement','','Be direct about your level of experience. A class, personal project or related skill can give useful context.'],
  [9,'learning','','Pick a small exercise you have tried. Name one sticking point and how you checked your progress.'],
  [10,'gap','','Choose a small first assignment, a learning resource and a way to verify your progress.'],
  [11,'gap','transfer','Name one habit you can transfer from a familiar tool. Describe what you would need to learn from scratch.'],
  [12,'action','','Explain what changed for the people using your work. Use an observable example if you have no numbers.'],
  [13,'obstacle','','Identify the constraint, the alternatives you considered and the step you took to recover.'],
  [14,'team','','Use “we” for the shared goal and “I” for your decision. Mention what another teammate handled.'],
  [15,'impact','','Explain how you checked the result and which other factors could have affected it.'],
  [16,'impact','baseline','Compare the same metric over two similar periods. Give the starting value and how you collected it.'],
  [17,'vague','','Zoom in on a single moment. Where were you, what did you do and what changed afterward?'],
  [18,'general','deadline','Explain the trade-off, how you ranked the options and who needed to hear about your decision.'],
  [19,'general','disagreement','Explain both viewpoints fairly. Describe how you tested an assumption or reached an agreement.']
]

const collection = '/collections/rehearse_hints_v1'
export const points = library.map(([id,kind,topic,hint])=>({
  id,vector:coachVector({kind,topic,question:''}),payload:{hint}
}))
const size = points[0].vector.length
export function validVector(v) {
  return Array.isArray(v) && v.length===size && v.every(n=>n===0||n===1||n===2) && v.some(Boolean)
}

async function request(path,method='GET',body) {
  const response=await fetch(process.env.QDRANT_URL+collection+path,{
    method,headers:{'Content-Type':'application/json'},body:JSON.stringify(body),
    signal:AbortSignal.timeout(3000)
  })
  if (!response.ok) throw Error('Qdrant returned '+response.status)
  return (await response.json()).result
}

export async function seed() {
  if (!(await request('/exists')).exists) {
    await request('','PUT',{vectors:{size,distance:'Cosine'}})
  }
  await request('/points?wait=true','PUT',{points})
}

export async function retrieve(query) {
  const result=await request('/points/query','POST',{query,limit:1,with_payload:true})
  return result.points[0].payload.hint
}
