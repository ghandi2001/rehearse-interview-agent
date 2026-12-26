import { readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { aiCases } from './ai.cases'
import { observe } from './ai.harness'
import { assess, caseResult, summarize } from './ai.metrics'
import { render } from './ai.report'

export async function evaluate() {
  const results = []
  for (const c of aiCases) {
    const rows = []
    for (const t of c.trials) rows.push(assess(c, t, await observe(c, t)))
    results.push(caseResult(c, rows))
  }
  return summarize(results)
}

export function current(files: ReturnType<typeof render>) {
  return readFileSync('eval/ai.results.json', 'utf8') === files.json &&
    readFileSync('eval/AI.md', 'utf8') === files.markdown
}

async function main(args: string[]) {
  if (args.length > 1 || (args.length && args[0] !== '--check')) throw Error('Invalid arguments')
  const start = performance.now()
  const report = await evaluate()
  const elapsed = performance.now() - start
  const files = render(report)
  console.table(report.byCategory)
  console.log({ ...report.overall, trials: report.trials, offlineMs: Math.round(elapsed) })
  for (const c of report.cases.filter((c) => !c.pass)) console.error(c.id, c.title)
  if (args.length) {
    if (!current(files)) {
      console.error('گزارش‌ها با اجرای تازه همخوانی ندارند.')
      return 2
    }
    console.log('هر دو گزارش با اجرای تازه یکسان هستند.')
  } else {
    writeFileSync('eval/ai.results.json', files.json)
    writeFileSync('eval/AI.md', files.markdown)
  }
  return report.overall.failed ? 1 : 0
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main(process.argv.slice(2)).then((code) => { process.exitCode = code }).catch(() => {
    console.error('اجرای آفلاین یا بررسی گزارش‌ها ممکن نشد.')
    process.exitCode = 2
  })
}
