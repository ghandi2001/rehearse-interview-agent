import { faNumber as n } from '../src/lib/persian'
import { markers } from './ai.cases'
import type { summarize } from './ai.metrics'

type Report = ReturnType<typeof summarize>
const fraction = (m: Report['overall']) => m.total ? n(m.passed) + ' از ' + n(m.total) +
  ' (' + n(Math.round(m.rate! * 1000) / 10) + '٪)' : 'ناموجود'
const stage = (v: boolean | null) => v === null ? 'نامرتبط' : v ? 'پذیرش' : 'رد'
export function render(report: Report) {
  const { overall, integration, heuristic } = report
  const lines = [
    '# ارزیابی آفلاین هوش مصنوعی',
    'این گزارش رفتار مصاحبه‌گر را با داده‌های ساختگی بررسی می‌کند. هیچ نمره‌ای به کارجو اختصاص نمی‌یابد.',
    'کیفیت مدل زنده، زمان پاسخ آن، مصرف توکن و هزینهٔ واقعی اندازه‌گیری نشده‌اند.',
    '## نتیجهٔ آزمون‌ها',
    fraction(overall) + ' موفق، ' + n(overall.failed) + ' ناموفق در ' + n(report.trials) + ' حالت مستقل.',
    ...report.byCategory.map((r) => '- ' + r.title + ' — ' + fraction(r)),
    '## پذیرش و رد پاسخ‌های دارای برچسب',
    'خطاهای انتقال از مخرج حذف می‌شوند. مرورگر جداگانه با همان داده آزمایش می‌شود، حتی اگر سرور آن را رد کند. تکرار پرسش فقط در مرورگر قابل تشخیص است.',
    ...([['سرور', report.backend], ['مرورگر', report.browser], ['مسیر کامل', report.combined]] as const)
      .map(([title, r]) => title + ' — پذیرش معتبر ' + fraction(r.acceptance) + '، رد نامعتبر ' + fraction(r.rejection)
        + '، پذیرش نادرست ' + n(r.falseAcceptance) + '، رد نادرست ' + n(r.falseRejection)),
    '## بررسی قطعی یکپارچگی',
    'بازگشت به حالت محلی — ' + fraction(integration.fallback),
    'بازپخش و خروجی — ' + fraction(integration.replay),
    'پیشگیری از تکرار در حالت‌های دارای درخواست — ' + fraction(integration.duplicate),
    'نقض حریم خصوصی — ' + n(integration.privacy.failed) + ' از ' + n(integration.privacy.total),
    '## بررسی محتوای مثال‌های برچسب‌خورده',
    'ملاک، تشخیص موضوع و پذیرش یا کنار گذاشتن پاسخ طبق انتظار هر مثال است. این بررسی تقریبی است. تطبیق واژه درستی علمی را ثابت نمی‌کند.',
    'پیگیری شغلی — ' + fraction(heuristic.intent),
    'مفاهیم فنی — ' + fraction(heuristic.concept),
    'ساختار فارسی — ' + fraction(heuristic.persian),
    'فرض نادرست نمایش‌یافته — ' + n(heuristic.assumption.failed) + ' از ' + n(heuristic.assumption.total),
    'داوری شغلی نمایش‌یافته — ' + n(heuristic.judgment.failed) + ' از ' + n(heuristic.judgment.total),
    '## جزئیات آزمون‌ها',
    ...report.cases.flatMap((c) => [
      '### ' + c.id + ' — ' + c.title + (c.pass ? ' (موفق)' : ' (ناموفق)'),
      c.decision,
      ...c.trials.flatMap((r) => [
        '**' + r.label + '** — انتظار ' + r.expected + '، تعداد فراخوانی ' + n(r.expectedCalls),
        'مشاهده — وضعیت سرور ' + (r.status === null ? 'بدون درخواست' : n(r.status)) +
          '، اعتبارسنج مرورگر ' + stage(r.browser) + '، فراخوانی ساختگی ' + n(r.calls),
        ...(!r.installed && r.offered ? ['نمونهٔ ساختگی — ' + r.offered.question + ' ' + r.offered.feedback] : []),
        (r.installed ? 'پرسش پذیرفته‌شده' : 'پرسش محلی') + ' — ' + r.question,
        ...(r.feedback ? ['پیشنهاد — ' + r.feedback] : []),
        ...r.failures.map((f) => '**ناموفق** — ' + f),
      ]),
    ]),
  ]
  const json = JSON.stringify(report, null, 2) + '\n'
  const markdown = lines.join('\n\n') + '\n'
  if (markers.some((m) => json.includes(m) || markdown.includes(m)) ||
      /Bearer |unused-embedding-fixture|sk-[a-zA-Z0-9_-]{16,}/.test(json + markdown))
    throw Error('Unsafe report')
  return { json, markdown }
}
