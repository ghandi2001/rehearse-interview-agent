import { writeFileSync } from 'node:fs'
import { interview, type Version } from '../src/agent'
import { cases } from './cases'
import { decisions } from './decisions'

if (cases.length !== decisions.length) throw Error('Each case needs a decision')
const versions: Version[] = [1, 2, 3]
const results = cases.map(({ check, ...c }, i) => {
  const runs = versions.map((version) => {
    const { message: reply } = interview(c.setup, c.answers, version)
    return { version, reply, pass: check.test(reply) }
  })
  return { id: i + 1, ...c, pattern: check.toString(), runs, decision: decisions[i] }
})
const summary = versions.map((version, i) => ({
  version,
  passed: results.filter((r) => r.runs[i].pass).length,
  improved: results.filter((r) => !r.runs[0].pass && r.runs[i].pass).length,
  regressed: results.filter((r) => r.runs[0].pass && !r.runs[i].pass).length,
}))
console.table(summary)
writeFileSync('eval/results.json', JSON.stringify(results, null, 2) + '\n')

const names = ['Baseline', 'Evidence', 'Follow-ups']
const log = [
  '# Interviewer decision log',
  'Each run replays all ' +
    cases.length +
    ' synthetic English cases. The full reply is the evidence. A pass means it matched the case’s stated wording check. See results.json for the regular expressions and exact input strings.',
  '| Version | Passed | Improved vs baseline | Regressed vs baseline | Decision |',
  '| --- | --- | --- | --- | --- |',
  ...summary.map(({ passed, improved, regressed }, i) =>
    [
      '| ' + names[i],
      passed,
      improved,
      regressed,
      [
        'Preserve for comparison',
        'Keep word boundaries, aliases, optional-skill ordering and evidence cues',
        'Keep command handling, ownership priority, metric and transferable skill probes',
      ][i] + ' |',
    ].join(' | '),
  ),
  '## Remaining limitations',
  'These cases guided the implementation. They do not measure performance on unseen interviews. English keywords can miss an unfamiliar role or misread a denial spanning clauses. The classifier can confuse mixed answers, and checking one reply cannot establish overall interview quality. The agent gives practice prompts, never a hiring recommendation.',
]
for (const r of results) {
  log.push(
    '## ' + r.id + '. ' + r.title + ' · ' + r.category,
    '**Job** ' + JSON.stringify(r.setup.job),
    '**Résumé** ' + JSON.stringify(r.setup.resume),
    '**Answer history** ' + JSON.stringify(r.answers) + ' · ' + r.setup.length + ' questions',
    '**Pass condition** ' + r.condition,
    ...r.runs.map(
      ({ reply, pass }, i) => '**' + names[i] + ' · ' + (pass ? 'Pass' : 'Fail') + '** “' + reply + '”',
    ),
    '**Decision** ' + r.decision,
  )
}
writeFileSync('eval/DECISIONS.md', log.join('\n\n').replaceAll('|\n\n|', '|\n|') + '\n')
