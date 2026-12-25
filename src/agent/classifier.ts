import { examplesFa } from './fa'
import { normalize as normalizeFa } from '../lib/persian'
// Labelled answer fragments, separate from the evaluation inputs.
const examples = {
  gap: [
    'I have never done that',
    'I do not have experience',
    "I haven't used it before",
    'not yet but I want to learn',
    'no experience with this',
    "I don't know how",
    'I am new to that',
    "I haven't worked with the tool",
    'I have no background in it',
  ],
  team: [
    'we built it together',
    'we launched a product',
    'the team delivered a feature',
    'our group worked on a project',
    'we improved our performance',
    'we designed the process',
    'my team created a dashboard',
    'we implemented a solution',
    'we shipped on time',
  ],
  impact: [
    'I cut costs by half',
    'this resulted in fewer errors',
    'I reduced the time from hours to minutes',
    'it increased retention',
    'sales grew',
    'I saved money',
    'I improved response time',
    'revenue went up',
    'the rate dropped',
    'we doubled our conversion rate',
  ],
  obstacle: [
    'we missed the deadline',
    'I faced a difficult challenge',
    'the deployment failed',
    'the project went wrong',
    'I made a mistake',
    'I struggled with a bug',
    'I disagree with a colleague',
    'we had a conflict',
    'the hardest part was a setback',
  ],
  action: [
    'I built the system',
    'I designed a workflow',
    'I created a report',
    'I wrote code',
    'I led a project',
    'I managed the launch',
    'I implemented changes',
    'I automated the manual steps',
    'I worked on the feature',
    'I organized a workshop',
  ],
  vague: [
    'yes',
    'sure',
    'maybe',
    'a bit',
    'it was good',
    'I am pretty good at that',
    'I have used it',
    'I know it well',
    'I have some experience',
    'I use it regularly',
  ],
}
export type Intent = keyof typeof examples
type Vector = Map<string, number>
const fit = (samplesByIntent: Record<Intent, string[]>, persian: boolean) => {
  const rows = Object.entries(samplesByIntent).flatMap(([label, samples]) =>
    samples.map((sample) => ({ label: label as Intent, tokens: features(sample) })),
  )

  function features(text: string) {
    const tokens = persian
      ? (normalizeFa(text).match(/[\p{L}']+/gu) ?? [])
      : (text
          .toLowerCase()
          .replaceAll('’', "'")
          .match(/[a-z']+/g) ?? [])
    return [...new Set([...tokens, ...tokens.slice(1).map((w, i) => tokens[i] + ' ' + w)])]
  }

  // Fit a nearest-centroid classifier in TF-IDF space once, at module load.
  const df: Vector = new Map()
  for (const { tokens } of rows) for (const t of tokens) df.set(t, (df.get(t) ?? 0) + 1)
  function normalize(v: Vector) {
    const length = Math.hypot(...v.values()) || 1
    for (const [t, weight] of v) v.set(t, weight / length)
    return v
  }
  function vector(tokens: string[]) {
    const v: Vector = new Map()
    for (const t of tokens) if (df.has(t)) v.set(t, Math.log((rows.length + 1) / (1 + df.get(t)!)) + 1)
    return normalize(v)
  }
  const centroids = new Map<Intent, Vector>()
  for (const { label, tokens } of rows) {
    const center: Vector = centroids.get(label) ?? new Map()
    for (const [t, value] of vector(tokens)) center.set(t, (center.get(t) ?? 0) + value)
    centroids.set(label, center)
  }
  for (const v of centroids.values()) normalize(v)

  return (answer: string): Intent => {
    const v = vector(features(answer))
    let best: Intent = 'vague',
      score = 0.1
    for (const [label, center] of centroids) {
      let similarity = 0
      for (const [t, value] of v) similarity += value * (center.get(t) ?? 0)
      if (similarity > score) {
        best = label
        score = similarity
      }
    }
    return best
  }
}
const english = fit(examples, false)
const persian = fit(examplesFa, true)
export function classify(answer: string) {
  return /[\u0600-\u06ff]/.test(answer) ? persian(answer) : english(answer)
}
