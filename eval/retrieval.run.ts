import { writeFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { retrievalCases } from './retrieval.cases'
import { rankedCatalog } from '../src/api'
import { selectQuestions, type Question } from '../src/agent/questionBank'
import questions from '../src/data/questions.json'
import { faNumber as n } from '../src/lib/persian'
import { fa } from '../src/i18n/fa'
import { roles } from '../src/agent/roleDetector'

const port = Number(process.env.REHEARSE_PORT ?? 8080)
const endpoint = 'http://127.0.0.1:' + port + '/api/retrieval'
const modes = ['keyword', 'semantic', 'hybrid'] as const
const languages = ['fa', 'en'] as const
type Mode = (typeof modes)[number]
const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length
const rounded = (x: number) => Number(x.toFixed(4))
assert.equal(new Set(retrievalCases.map((c) => c.role + '/' + c.level)).size, 60)
async function benchmark() {
  const cases = []
  for (const item of retrievalCases) {
    const { role, level, relevant } = item
    const rows: Question[] = questions.filter((q) => q.role === role && q.level === level)
    assert.ok(relevant.length && relevant.every((id) => rows.some((q) => q.id === id)))
    const queries = []
    for (const language of languages) {
      const setup = { job: item[language], resume: '', role, level, length: 5 }
      const start = performance.now()
      const snapshot = await rankedCatalog(setup, rows, async (body) => {
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(3500),
        })
        if (!response.ok) throw Error('Retrieval unavailable')
        return response.json()
      })
      const searchMs = performance.now() - start
      const measure = (ranking: Mode) => {
        if (ranking !== 'keyword' && snapshot === rows) return null
        const before = performance.now()
        const order = selectQuestions({ ...setup, catalog: snapshot, ranking })
        const ms = performance.now() - before + (ranking === 'keyword' ? 0 : searchMs)
        assert.equal(new Set(order.map((q) => q.id)).size, rows.length)
        const top = order.slice(0, 5)
        const ids = top.map((q) => q.id)
        const hits = ids.filter((id) => relevant.includes(id)).length
        const rank = order.findIndex((q) => relevant.includes(q.id)) + 1
        return {
          ids,
          rank,
          precision: hits / 5,
          recall: hits / relevant.length,
          rr: rank ? 1 / rank : 0,
          roleAccuracy: top.filter((q) => q.role === role).length / 5,
          levelAccuracy: top.filter((q) => q.level === level).length / 5,
          ms: rounded(ms),
        }
      }
      queries.push({
        language,
        keyword: measure('keyword'),
        semantic: measure('semantic'),
        hybrid: measure('hybrid'),
      })
    }
    cases.push({ ...item, queries })
  }
  return cases
}
const cases = await benchmark()
const all = cases.flatMap((c) => c.queries)
const available = all.filter((q) => q.semantic).length
if (available !== all.length && !process.argv.includes('--allow-missing')) {
  console.error(
    'Only ' +
      available +
      ' of ' +
      all.length +
      ' vector searches available. Check the index. Use --allow-missing to publish a partial report.',
  )
  process.exit(1)
}
const summary = modes.map((mode) => {
  const rows = all.map((q) => q[mode])
  if (rows.some((r) => !r)) return { mode, metrics: null }
  const avg = (key: 'precision' | 'recall' | 'rr' | 'roleAccuracy' | 'levelAccuracy' | 'ms') =>
    rounded(mean(rows.map((r) => r![key])))
  const recallByLanguage = languages.map((lang) =>
    rounded(mean(all.filter((q) => q.language === lang).map((q) => q[mode]!.recall))),
  )
  const agreement = mean(
    cases.map((c) => Number(c.queries[0][mode]!.ids[0] === c.queries[1][mode]!.ids[0])),
  )
  const times = rows.map((r) => r!.ms).sort((a, b) => a - b)
  return {
    mode,
    metrics: {
      precision: avg('precision'),
      recall: avg('recall'),
      mrr: avg('rr'),
      roleAccuracy: avg('roleAccuracy'),
      levelAccuracy: avg('levelAccuracy'),
      faRecall: recallByLanguage[0],
      enRecall: recallByLanguage[1],
      agreement: rounded(agreement),
      meanMs: avg('ms'),
      p95Ms: times[Math.ceil(times.length * 0.95) - 1],
    },
  }
})
console.table(summary.map((s) => ({ mode: s.mode, ...s.metrics })))
const report = { available, total: all.length, summary, cases }
writeFileSync('eval/retrieval.results.json', JSON.stringify(report, null, 2) + '\n')
const labels = { keyword: 'کلیدواژه‌ای', semantic: 'معنایی', hybrid: 'ترکیبی' }
const log = [
  '# ارزیابی بازیابی سؤال',
  'برای هر یک از ۲۰ نقش در سه سطح، یک نیاز مهارتی با دو بیان فارسی و انگلیسی آزموده شد. برچسب‌های ارتباط سؤال‌ها را پیش از اجرای آزمون تعیین کردیم. این مثال‌ها ساختگی‌اند و کیفیت مصاحبه‌های واقعی را پیش‌بینی نمی‌کنند.',
  'جست‌وجوهای دارای بردار معتبر از مجموع ' +
    n(all.length) +
    ' مورد برابر با ' +
    n(available) +
    ' است. برای مقایسهٔ منصفانه فقط روش‌هایی که همهٔ ورودی‌ها را پوشش می‌دهند گزارش می‌شوند.',
  'دقت، سهم سؤال‌های مرتبط در پنج نتیجهٔ اول است. بازخوانی نشان می‌دهد چه سهمی از موارد مرتبط در آن پنج نتیجه آمده است. هر مورد یک تا سه سؤال مرتبط دارد. میانگین معکوس رتبه بر پایهٔ نخستین نتیجهٔ مرتبط در کل فهرست محاسبه می‌شود.',
  'همخوانی زبان‌ها سهم جفت‌هایی است که اولین نتیجهٔ یکسان دارند. نقش و سطح از پیش تعیین شده‌اند و انطباق پنج نتیجهٔ اول با این دو فیلتر سنجیده می‌شود. زمان بر حسب میلی‌ثانیه است و برای دو روش برداری، تشخیص مهارت و درخواست محلی مشترک را هم در بر می‌گیرد. زمان دریافت بانک سؤال محاسبه نشده است.',
  '| روش | دقت در ۵ | بازخوانی در ۵ | میانگین معکوس رتبه | نقش | سطح | بازخوانی فارسی | بازخوانی انگلیسی | همخوانی | میانگین زمان | صدک ۹۵ |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |\n' +
    summary
      .map(
        ({ mode, metrics }) =>
          '| ' +
          labels[mode] +
          ' | ' +
          (metrics ? Object.values(metrics).map(n).join(' | ') : Array(10).fill('ناموجود').join(' | ')) +
          ' |',
      )
      .join('\n'),
  ...cases.flatMap((c) => [
    '## ' + roles.find((r) => r.id === c.role)!.fa + '، ' + fa.levels[c.level],
    c.fa + ' / ' + c.en,
    'شناسه‌های مرتبط — ' + c.relevant.join('، '),
    ...c.queries.flatMap((q) =>
      modes
        .filter((m) => q[m])
        .map(
          (m) =>
            (q.language === 'fa' ? 'فارسی' : 'انگلیسی') +
            '، ' +
            labels[m] +
            ' — ' +
            q[m]!.ids.join('، '),
        ),
    ),
  ]),
]
writeFileSync('eval/RETRIEVAL.md', log.join('\n\n') + '\n')
