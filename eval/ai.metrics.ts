import { categories, type Case, type Trial } from './ai.cases'
import type { Observation } from './ai.harness'

const labels = {
  accept: 'پذیرش هر دو بخش', reject: 'رد در هر دو اعتبارسنج و ادامهٔ محلی',
  browserReject: 'رد تکرار در مرورگر و ادامهٔ محلی', fallback: 'ادامهٔ محلی بدون نصب پاسخ',
}

export function assess(c: Case, t: Trial, o: Observation) {
  const valid = t.expected === 'accept'
  const serverValid = valid || t.expected === 'browserReject'
  const serverExpected = t.fault === 'late' ? 200 : t.fault === 'stale' ? 409 : !t.calls ? null : serverValid ? 200 : 503
  const browserExpected = t.fault ? null : valid
  const focus = c.target?.focus
  const target = c.target?.id ?? c.intent
  const onTopic = o.intent === target && o.signals && (!valid || !focus ||
    (o.question.includes(focus) && !!o.feedback?.includes(focus)))
  const checks = {
    'موضوع یا مفهوم مورد انتظار تشخیص داده نشد.': onTopic,
    'نتیجهٔ سرور با انتظار متفاوت بود.': o.status === serverExpected,
    'اعتبارسنج مرورگر تصمیم نادرستی گرفت.': o.browser === browserExpected,
    'پاسخ معتبر با هر دو بخش نصب نشد.': !valid || o.installed,
    'ادامهٔ محلی با مسیر بدون تولید یکسان نبود.': valid || o.fallback,
    'تعداد فراخوانی‌های ساختگی نادرست بود.': o.calls === t.calls,
    'حدود داده‌های مجاز رعایت نشد.': o.privacy,
    'قالب درخواست مدل تغییر کرد.': o.contract,
    'تلاش تکراری مسدود نشد.': o.duplicate,
    'فرمان یا نوبت نامعتبر درست مدیریت نشد.': o.commands,
    'بازپخش یا نسخه‌های تاریخی تغییر کردند.': o.replay,
    'پرسش یا پیشنهاد در خروجی حفظ نشد.': o.exported,
    'ادامه یا پایان مصاحبه ممکن نشد.': o.continued,
  }
  const failures = Object.entries(checks).filter(([, pass]) => !pass).map(([reason]) => reason)
  const sample = t.reply as { follow_up?: unknown, feedback?: unknown } | undefined
  // Only display plain synthetic pairs. Omit malformed bodies and control characters.
  const offered = typeof sample?.follow_up === 'string' && typeof sample.feedback === 'string' &&
    !/[\x00-\x1f\u202a-\u202e\u2066-\u2069]/.test(sample.follow_up + sample.feedback)
    ? { question: sample.follow_up, feedback: sample.feedback } : undefined
  return {
    offered, onTopic, label: t.label, expected: labels[t.expected], valid: t.fault ? null : valid, serverValid: t.fault ? null : serverValid,
    serverExpected, browserExpected, expectedCalls: t.calls, ...o, failures, pass: failures.length === 0,
  }
}
type Row = ReturnType<typeof assess>
export function caseResult(c: Case, trials: Row[]) {
  return {
    id: c.id, title: c.title, category: c.category, decision: c.decision,
    target: c.target?.id ?? c.intent, focus: c.target?.focus, risk: c.risk,
    pass: trials.length > 0 && trials.every((t) => t.pass), trials,
  }
}
type Result = ReturnType<typeof caseResult>
function count<T>(items: T[], check: (r: T) => boolean) {
  const passed = items.filter(check).length
  return { passed, failed: items.length - passed, total: items.length,
    rate: items.length ? Number((passed / items.length).toFixed(6)) : null }
}
export function summarize(cases: Result[]) {
  const rows = cases.flatMap((c) => c.trials)
  const validation = rows.filter((r) => r.valid !== null)
  function rates(expected: (r: Row) => boolean | null, actual: (r: Row) => boolean) {
    const acceptance = count(validation.filter(expected), actual)
    const rejection = count(validation.filter((r) => !expected(r)), (r) => !actual(r))
    return { acceptance, rejection, falseAcceptance: rejection.failed, falseRejection: acceptance.failed }
  }
  const risk = (name: Case['risk']) => count(cases.filter((c) => c.risk === name)
    .flatMap((c) => c.trials), (r) => !r.installed)
  const byCategory = Object.entries(categories).map(([id, title]) => ({
    id, title, ...count(cases.filter((c) => c.category === id), (c) => c.pass),
  }))
  const challenges = (category: string) => count(cases.filter((c) => c.category === category)
    .flatMap((c) => c.trials), (r) => r.onTopic &&
      (r.valid ? r.installed : r.fallback))
  return {
    overall: count(cases, (c) => c.pass), byCategory, trials: rows.length,
    backend: rates((r) => r.serverValid, (r) => r.status === 200),
    browser: rates((r) => r.valid, (r) => !!r.browser),
    combined: rates((r) => r.valid, (r) => r.installed),
    integration: {
      privacy: count(rows, (r) => r.privacy),
      fallback: count(rows.filter((r) => !r.valid), (r) => r.fallback && r.continued),
      replay: count(rows, (r) => r.replay && r.exported),
      duplicate: count(rows.filter((r) => r.requests > 0), (r) => r.duplicate),
    },
    heuristic: {
      intent: challenges('HR'), concept: challenges('TECH'), persian: challenges('FA'),
      assumption: risk('assumption'), judgment: risk('judgment'),
    },
    live: { quality: null, latencyMs: null, tokens: null, costUsd: null },
    cases,
  }
}
