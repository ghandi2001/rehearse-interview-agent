import { writeFileSync } from 'node:fs'
import { interview, type Version } from '../src/agent'
import { cases } from './cases'
import { decisions } from './decisions'

if (cases.length !== decisions.length) throw Error('Each case needs a decision')
const versions: Version[] = [1, 2, 3, 4]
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

const names = ['Baseline', 'Evidence', 'Follow-ups', 'Evidence-safe clarification']
const log = [
  '# Interviewer decision log',
  'Each run replays all ' +
    cases.length +
    ' synthetic cases, including technical mode. The full reply is the evidence. A pass means it matched the case’s stated wording check. See results.json for the regular expressions and exact input strings.',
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
        'Preserve neutral clarification when the résumé has no evidence of a requirement',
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

// Keep the English historical report independent from the localized suite.
import { persianCases } from './cases.fa'
import { decisionsFa } from './decisions.fa'
import { faNumber } from '../src/lib/persian'
if (persianCases.length !== decisionsFa.length) throw Error('Missing Persian decision')
const persian = persianCases.map(({ check, ...c }, i) => ({
  id: i + 1,
  ...c,
  pattern: check.toString(),
  decision: decisionsFa[i],
  runs: versions.map((version) => {
    const reply = interview(c.setup, c.answers, version).message
    return { version, reply, pass: check.test(reply) }
  }),
}))
const stages = ['نسخهٔ اولیه', 'بررسی رزومه', 'پیگیری پاسخ', 'پرسش بی‌طرفانه']
const scores = stages.map((name, i) => ({
  name,
  passed: persian.filter((r) => r.runs[i].pass).length,
  improved: persian.filter((r) => !r.runs[0].pass && r.runs[i].pass).length,
  regressed: persian.filter((r) => r.runs[0].pass && !r.runs[i].pass).length,
}))
console.table(scores)
const verdict = (pass: boolean) => (pass ? 'موفق' : 'ناموفق')
const report = [
  '# گزارش ارزیابی مصاحبه‌گر فارسی',
  'هر چهار نسخه با همان ' +
    faNumber(persian.length) +
    ' نمونهٔ ساختگی اجرا شدند. ملاک موفقیت، تطبیق متن پاسخ با شرط مشخص هر آزمون است.',
  [
    '| نسخه | موفق | بهبود نسبت به نسخهٔ اولیه | پسرفت نسبت به نسخهٔ اولیه |',
    '| --- | --- | --- | --- |',
    ...scores.map(
      (s) =>
        '| ' +
        [s.name, faNumber(s.passed), faNumber(s.improved), faNumber(s.regressed)].join(' | ') +
        ' |',
    ),
  ].join('\n'),
  'تطبیق نام مهارت‌ها و بررسی سابقه را در نسخهٔ دوم حفظ کردیم. در نسخهٔ سوم تشخیص فرمان، اعداد و مهارت‌های قابل انتقال را به آن افزودیم. نسخهٔ چهارم هنگام توضیح دوباره هم سابقه‌ای را فرض نمی‌کند.',
  'این مثال‌ها در توسعه به کار رفته‌اند. نتیجهٔ آن‌ها تضمین کیفیت در مصاحبه‌های جدید نیست. عبارت‌های چندپهلو، جمله‌های طولانی و مهارت‌های خارج از واژه‌نامه هنوز ممکن است خطا ایجاد کنند.',
]
for (const row of persian) {
  report.push(
    '## ' + faNumber(row.id) + ' ـ ' + row.title,
    '**شرح شغل** ' + JSON.stringify(row.setup.job),
    '**رزومه** ' + JSON.stringify(row.setup.resume),
    '**پاسخ‌های قبلی** ' + JSON.stringify(row.answers) + ' · ' + faNumber(row.setup.length) + ' سؤال',
    '**شرط موفقیت** ' + row.condition,
    ...row.runs.map((r, i) => '**' + stages[i] + ' · ' + verdict(r.pass) + '** «' + r.reply + '»'),
    '**تصمیم** ' + row.decision,
  )
}
writeFileSync('eval/results.fa.json', JSON.stringify(persian, null, 2) + '\n')
writeFileSync('eval/DECISIONS.fa.md', report.join('\n\n') + '\n')

import { technicalCases } from './technical.cases'
import { technicalDecisions } from './technical.decisions'
import { questionById } from '../src/agent/questionBank'
if (technicalCases.length !== technicalDecisions.length) throw Error('Missing technical decision')
const technical = technicalCases.map(({ check, ...fixture }, i) => {
  const { setup, answers, expected, follow } = fixture
  const { turns, message } = interview(setup, answers)
  const current = turns.at(-1)
  const question = questionById(current?.questionId ?? '')
  const expectedRole = expected.split('-')[0]
  return {
    id: i + 1,
    ...fixture,
    pattern: check.toString(),
    decision: technicalDecisions[i],
    runs: [
      {
        reply: question ? question.role + ' / ' + question.level : '—',
        pass: question?.role === expectedRole && question?.level === setup.level,
      },
      { reply: current?.questionId ?? '—', pass: current?.questionId === expected },
      {
        reply: message,
        pass:
          !!current &&
          !!current.followUp === follow &&
          check.test(message) &&
          (answers[0] !== 'ساده‌تر بپرس' || turns.length === 1),
      },
    ],
  }
})
const checks = ['نقش و سطح', 'انتخاب سؤال', 'متن و پیگیری']
const totals = checks.map((name, i) => ({
  name,
  passed: technical.filter((row) => row.runs[i].pass).length,
}))
console.table(totals)
const techReport = [
  '# ارزیابی تمرین فنی',
  'سه بررسی مستقل روی ' +
    faNumber(technical.length) +
    ' نمونهٔ ساختگی انجام شد. این بررسی‌ها نمرهٔ کارجو یا برآورد کیفیت علمی پاسخ‌ها نیستند.',
  ...totals.map((t) => t.name + ' — ' + faNumber(t.passed) + ' موفق'),
  ...technical.flatMap((r) => [
    '## ' + faNumber(r.id) + ' ـ ' + r.title,
    '**ورودی** ' + JSON.stringify(r.setup),
    '**پاسخ‌ها** ' + JSON.stringify(r.answers),
    '**شرط** ' + r.condition,
    ...r.runs.map((run, i) => '**' + checks[i] + ' · ' + verdict(run.pass) + '** ' + run.reply),
    '**تصمیم** ' + r.decision,
  ]),
]
writeFileSync('eval/technical.results.json', JSON.stringify(technical, null, 2) + '\n')
writeFileSync('eval/TECHNICAL.md', techReport.join('\n\n') + '\n')
if (technical.some((r) => r.runs.some((run) => !run.pass))) process.exitCode = 1
