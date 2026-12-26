import aiLog from '../eval/AI.md?raw'
import { aiReport, aiRows, categoryName, portion } from './aiEvaluation'
import retrievalResults from '../eval/retrieval.results.json'
import retrievalLog from '../eval/RETRIEVAL.md?raw'
import { roles } from './agent/roleDetector'
import { questionById } from './agent/questionBank'
import technicalResults from '../eval/technical.results.json'
import technicalLog from '../eval/TECHNICAL.md?raw'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { fa } from '@/i18n/fa'
import { useState } from 'react'
import practiceResults from '../eval/results.fa.json'
import practiceLog from '../eval/DECISIONS.fa.md?raw'
import { download } from './files'
import { ArrowDownToLine, Search, ArrowLeft } from 'lucide-react'
import { faNumber as n, normalize } from '@/lib/persian'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from '@/components/ui/accordion'

const copy = fa.aiEvaluation
const measurements = {
  acceptance: aiReport.combined.acceptance, rejection: aiReport.combined.rejection,
  ...aiReport.integration, ...aiReport.heuristic,
}
const practiceNames = ['نسخهٔ اولیه', 'بررسی رزومه', 'پیگیری پاسخ', 'پرسش بی‌طرفانه']
const filters: Record<string, string> = {
  all: 'همهٔ آزمون‌ها',
  Routine: 'معمولی',
  Ambiguous: 'مبهم',
  Edge: 'مرزی',
  improved: 'بهبود یافته',
}
const verdict = (pass: boolean) => (pass ? 'موفق' : 'ناموفق')
type Method = keyof typeof fa.retrievalMethods
type Metric = keyof typeof fa.retrievalMetrics
type Ranking = { ids: string[]; rank: number }
const methods = Object.keys(fa.retrievalMethods) as Method[]
const roleTitle = (id: string) => roles.find((r) => r.id === id)?.fa ?? id
const levelTitle = (level: string) => fa.levels[level as keyof typeof fa.levels]
export function Evaluations() {
  const [tab, setTab] = useState('practice')
  const ai = tab === 'ai'
  const [status, setStatus] = useState('all')
  const technical = tab === 'technical'
  const retrieval = tab === 'retrieval'
  const results = technical ? technicalResults : practiceResults
  const names = technical ? ['نقش و سطح', 'انتخاب سؤال', 'متن و پیگیری'] : practiceNames
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const selected = ai ? aiRows(query, filter, status) : []
  const matches = retrieval
    ? retrievalResults.cases.filter((c) =>
        normalize(
          [roleTitle(c.role), levelTitle(c.level), c.fa, c.en, c.role, ...c.relevant].join(' '),
        ).includes(normalize(query)),
      )
    : []
  const rows = results.filter(
    (r) =>
      (filter === 'all' ||
        filter === r.category ||
        (filter === 'improved' && !r.runs[0].pass && r.runs.at(-1)!.pass)) &&
      normalize(
        [r.id, r.title, r.condition, r.setup.job, r.setup.resume, ...r.answers, r.decision].join(' '),
      ).includes(normalize(query)),
  )
  return (
    <div className="mx-auto max-w-5xl pt-9 sm:pt-12">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold sm:text-3xl">ارزیابی مصاحبه‌گر</h1>
        <Button
          variant="outline"
          className="h-10 gap-2"
          onClick={() =>
            download(
              ai ? 'ارزیابی-هوش-مصنوعی.md' : retrieval ? 'ارزیابی-بازیابی.md' : technical ? 'ارزیابی-فنی.md' : 'گزارش-ارزیابی.md',
              ai ? aiLog : retrieval ? retrievalLog : technical ? technicalLog : practiceLog,
            )
          }
        >
          <ArrowDownToLine />
          دانلود گزارش
        </Button>
      </div>
      <ToggleGroup
        type="single"
        dir="rtl"
        aria-label="گروه ارزیابی"
        spacing={1}
        className="mt-6 grid w-full grid-cols-2 rounded-xl bg-card p-1 ring-1 ring-white/10 sm:flex sm:w-fit"
        value={tab}
        onValueChange={(v) => {
          if (v) {
            setTab(v)
            setFilter('all')
            setStatus('all')
            setQuery('')
          }
        }}
      >
        {(['practice', 'technical', 'retrieval', 'ai'] as const).map((v) => (
          <ToggleGroupItem
            key={v}
            value={v}
            className="h-9 rounded-lg px-2 text-xs sm:px-4 sm:text-sm text-neutral-400 data-[state=on]:bg-neutral-700 data-[state=on]:text-white"
          >
            {v === 'practice' ? fa.experience : fa[v]}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {ai ? (
        <>
          <h2 className="mt-7 text-xl font-bold">{copy.title}</h2>
          <p className="mt-2 text-sm leading-7 text-neutral-300">{copy.note} {copy.live}</p>
          <div className="mt-5 grid grid-cols-3 gap-2 sm:gap-4">
            {[aiReport.overall.total, aiReport.overall.passed, aiReport.overall.failed].map((value, i) => (
              <Card key={copy.counts[i]} className="gap-2 rounded-xl [--card-spacing:0.75rem] sm:[--card-spacing:1.25rem]">
                <CardHeader>
                  <CardTitle className="text-xs leading-5 text-neutral-300 sm:text-sm">{copy.counts[i]}</CardTitle>
                </CardHeader>
                <CardContent className="text-2xl font-bold tabular-nums sm:text-3xl">{n(value)}</CardContent>
              </Card>
            ))}
          </div>
          <Card className="mt-4 gap-4 rounded-xl">
            <CardHeader><CardTitle>{copy.categories}</CardTitle></CardHeader>
            <CardContent>
              <div className="grid gap-x-10 gap-y-4 sm:grid-cols-2">
                {aiReport.byCategory.map((row) => (
                  <div key={row.id}>
                    <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                      <span>{row.title}</span>
                      <span className="text-muted-foreground tabular-nums">{portion(row)}</span>
                    </div>
                    <Progress aria-label={row.title} value={row.rate * 100} className="h-1.5 bg-neutral-700" />
                  </div>
                ))}
              </div>
              <Accordion type="single" collapsible dir="rtl" className="mt-5 border-t border-white/10">
                <AccordionItem value="metrics">
                  <AccordionTrigger className="pb-1">{copy.measurements}</AccordionTrigger>
                  <AccordionContent className="mt-3 space-y-3 pb-1">
                    <p className="leading-7 text-muted-foreground">{copy.limits}</p>
                    <dl className="grid gap-x-10 gap-y-3 sm:grid-cols-2">
                      {Object.entries(measurements).map(([key, value]) => (
                        <div key={key} className="flex justify-between gap-2">
                          <dt>{copy.metrics[key as keyof typeof copy.metrics]}</dt>
                          <dd className="tabular-nums">{portion(value)}</dd>
                        </div>
                      ))}
                    </dl>
                  </AccordionContent>
                </AccordionItem>
              </Accordion>
            </CardContent>
          </Card>
          <div className="mt-8 mb-3 flex items-center gap-2">
            <h2 className="font-bold">{copy.details}</h2>
            <Badge variant="secondary" role="status">{n(selected.length)}</Badge>
          </div>
          <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_13rem_10rem]">
            <Input type="search" value={query} className="col-span-2 h-10 sm:col-span-1"
              aria-label={copy.search} placeholder={copy.search} onChange={(e) => setQuery(e.target.value)} />
            <Select dir="rtl" value={filter} onValueChange={setFilter}>
              <SelectTrigger aria-label={copy.category} className="w-full min-w-0 data-[size=default]:h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent dir="rtl" position="popper">
                <SelectItem value="all">{copy.all}</SelectItem>
                {aiReport.byCategory.map((c) => <SelectItem key={c.id} value={c.id}>{c.title}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select dir="rtl" value={status} onValueChange={setStatus}>
              <SelectTrigger aria-label={copy.status} className="w-full min-w-0 data-[size=default]:h-10">
                <SelectValue />
              </SelectTrigger>
              <SelectContent dir="rtl" position="popper">
                {Object.entries(copy.statuses).map(([key, value]) =>
                  <SelectItem key={key} value={key}>{value}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <Card className="rounded-xl py-0">
            <CardContent>
              {!selected.length && <p className="py-8 text-center text-muted-foreground">{copy.empty}</p>}
              <Accordion type="multiple" dir="rtl">
                {selected.map((c) => (
                  <AccordionItem key={c.id} value={c.id}>
                    <AccordionTrigger className="items-center gap-2 text-start leading-6">
                      <bdi dir="ltr" className="text-xs text-muted-foreground sm:w-20">{c.id}</bdi>
                      <span className="flex-1">{c.title}</span>
                      <span className="hidden text-xs text-muted-foreground sm:inline">{categoryName(c.category)}</span>
                      <Badge variant={c.pass ? 'secondary' : 'outline'}>{verdict(c.pass)}</Badge>
                    </AccordionTrigger>
                    <AccordionContent className="space-y-3 leading-7 wrap-anywhere">
                      <p>{c.decision}</p>
                      {c.trials.map((r) => (
                        <Card key={r.label} size="sm" className="gap-2 bg-secondary">
                          <CardHeader className="flex items-center justify-between">
                            <strong>{r.label}</strong><Badge variant="outline">{verdict(r.pass)}</Badge>
                          </CardHeader>
                          <CardContent className="space-y-1 text-neutral-300">
                            <p>{copy.expected} — {r.expected}</p>
                            {r.offered && !r.installed && <p>{copy.sample} — {r.offered.question} {r.offered.feedback}</p>}
                            <p>{copy.server} — {r.status === null ? copy.unavailable :
                              (r.status === 200 ? copy.accepted : copy.rejected) + ' (' + n(r.status) + ')'}</p>
                            <p>{copy.browser} — {r.browser === null ? copy.unavailable :
                              r.browser ? copy.accepted : copy.rejected}</p>
                            <p>{copy.calls} — {n(r.calls)} از {n(r.expectedCalls)}</p>
                            <p>{copy.observed} — {r.question}</p>
                            {r.feedback && <p>{copy.feedback} — {r.feedback}</p>}
                            {r.failures.map((f) => <p key={f} className="font-medium text-white">{copy.reason} — {f}</p>)}
                          </CardContent>
                        </Card>
                      ))}
                      <p className="text-xs leading-6 text-muted-foreground">{copy.comparison}</p>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </CardContent>
          </Card>
        </>
      ) : retrieval ? (
        <>
          <p className="mt-4 leading-7 text-muted-foreground">
            در این گزارش، {n(retrievalResults.cases.length)} نیاز مهارتی را به فارسی و انگلیسی جست‌وجو
            کرده‌ایم. از {n(retrievalResults.total)} جست‌وجو، {n(retrievalResults.available)} مورد نتیجهٔ
            برداری داشت.
          </p>
          <div className="mt-6 grid items-start gap-4 md:grid-cols-3">
            {retrievalResults.summary.map(({ mode, metrics }) => (
              <Card key={mode} className="gap-4 rounded-xl">
                <CardHeader className="flex items-center justify-between gap-2">
                  <CardTitle>{fa.retrievalMethods[mode as Method]}</CardTitle>
                  <Badge variant={metrics ? 'secondary' : 'outline'}>
                    {metrics ? 'اندازه‌گیری شد' : 'ناموجود'}
                  </Badge>
                </CardHeader>
                <CardContent>
                  {metrics ? (
                    <dl className="space-y-2 text-sm">
                      {(Object.keys(fa.retrievalMetrics) as Metric[]).map((key) => (
                        <div className="flex justify-between gap-2" key={key}>
                          <dt className="text-muted-foreground">{fa.retrievalMetrics[key]}</dt>
                          <dd className="text-end tabular-nums">
                            {key.endsWith('Ms')
                              ? n(metrics[key]) + ' میلی‌ثانیه'
                              : key === 'mrr'
                                ? n(metrics[key])
                                : n(Math.round(metrics[key] * 10000) / 100) + '٪'}
                          </dd>
                        </div>
                      ))}
                    </dl>
                  ) : (
                    <p className="text-sm leading-7 text-muted-foreground">
                      برای مقایسه باید جست‌وجوی برداری برای همهٔ ورودی‌ها اجرا شود.
                    </p>
                  )}
                </CardContent>
              </Card>
            ))}
          </div>
          <p className="my-5 text-sm leading-7 text-muted-foreground">
            دقت نشان می‌دهد چه سهمی از پنج سؤال اول مرتبط است. بازخوانی سهم سؤال‌های مرتبطی است که در پنج
            نتیجهٔ اول دیده می‌شوند. برای هر جست‌وجو یک تا سه سؤال مرتبط تعیین شده است. نقش و سطح از پیش
            مشخص‌اند.
          </p>
          <Input
            type="search"
            aria-label="جست‌وجوی آزمون‌ها"
            placeholder="جست‌وجوی نقش، سطح یا مهارت"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="mb-4 h-10 sm:max-w-sm"
          />
          <Card className="rounded-xl py-0">
            <CardContent>
              <Accordion type="multiple" dir="rtl">
                {!matches.length && (
                  <p role="status" className="py-8 text-center text-muted-foreground">
                    آزمونی با این مشخصات پیدا نشد.
                  </p>
                )}
                {matches.map((c) => (
                  <AccordionItem key={c.role + c.level} value={c.role + c.level}>
                    <AccordionTrigger className="items-center gap-2 text-start leading-6">
                      <span className="flex flex-1 flex-wrap items-center justify-between gap-2">
                        <span>{c.fa}</span>
                        <span className="text-xs text-muted-foreground">
                          {roleTitle(c.role)} · {levelTitle(c.level)}
                        </span>
                      </span>
                    </AccordionTrigger>
                    <AccordionContent className="space-y-3 leading-7">
                      <p dir="ltr" lang="en">
                        {c.en}
                      </p>
                      <strong>سؤال‌های مرتبط</strong>
                      {c.relevant.map((id) => (
                        <p key={id}>{questionById(id)?.question_fa}</p>
                      ))}
                      {c.queries.map((q) => (
                        <div key={q.language} className="space-y-2">
                          <Badge variant="secondary">{q.language === 'fa' ? 'فارسی' : 'انگلیسی'}</Badge>
                          {methods.map((method) => {
                            const result: Ranking | null = q[method]
                            return (
                              result && (
                                <div key={method}>
                                  <p>
                                    {fa.retrievalMethods[method]} · رتبهٔ اولین سؤال مرتبط{' '}
                                    {n(result.rank)}
                                  </p>
                                  <div className="flex flex-wrap gap-2" dir="ltr">
                                    {result.ids.map((id) => (
                                      <Badge
                                        key={id}
                                        variant={c.relevant.includes(id) ? 'default' : 'outline'}
                                      >
                                        {id}
                                      </Badge>
                                    ))}
                                  </div>
                                </div>
                              )
                            )
                          })}
                        </div>
                      ))}
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </CardContent>
          </Card>
          <p className="mt-5 text-muted-foreground">
            این گزارش بر پایهٔ داده‌های ساختگی است و عملکرد شما را ارزیابی نمی‌کند.
          </p>
        </>
      ) : (
        <>
          <p className="mt-3 leading-7 text-muted-foreground sm:text-base">
            {technical ? (
              <>
                در {n(results.length)} آزمون فنی، نقش و سطح، شناسهٔ سؤال و رفتار مصاحبه‌گر جداگانه بررسی
                می‌شوند. برای مشاهدهٔ ورودی و پاسخ، آزمون را باز کنید.
              </>
            ) : (
              <>
                پاسخ‌های چهار نسخهٔ مصاحبه‌گر را در {n(results.length)} آزمون فارسی مقایسه کنید. برای دیدن
                دلیل هر تغییر، روی عنوان آزمون بزنید.
              </>
            )}
          </p>
          <div className={'mt-7 grid gap-2 sm:gap-5 ' + (technical ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4')}>
            {names.map((name, i) => {
              const passed = results.filter((r) => r.runs[i].pass).length
              return (
                <Card
                  key={name}
                  className="gap-3 rounded-xl [--card-spacing:0.625rem] sm:[--card-spacing:1.5rem]"
                >
                  <CardHeader>
                    <CardTitle className="text-xs text-neutral-300 sm:text-base">{name}</CardTitle>
                  </CardHeader>
                  <CardContent>
                    <p className="mb-3 text-xs text-muted-foreground sm:text-sm">
                      <strong className="text-xl text-foreground sm:text-3xl">{n(passed)}</strong> از{' '}
                      {n(results.length)}
                    </p>
                    <Progress
                      aria-label={name}
                      className="h-1.5 bg-neutral-700"
                      value={(100 * passed) / results.length}
                    />
                  </CardContent>
                </Card>
              )
            })}
          </div>
          <div className="mt-8 mb-4 flex items-center justify-between gap-2">
            <div className="relative min-w-0 flex-1 sm:max-w-sm">
              <Search className="absolute start-3 top-3 size-4 text-muted-foreground" />
              <Input
                type="search"
                className="h-10 ps-10"
                aria-label="جست‌وجوی آزمون‌ها"
                placeholder="جست‌وجوی آزمون‌ها"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <Select dir="rtl" value={filter} onValueChange={setFilter}>
              <SelectTrigger
                aria-label="فیلتر آزمون‌ها"
                className="w-32 data-[size=default]:h-10 sm:w-40"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent dir="rtl" position="popper" align="end">
                {Object.entries(filters)
                  .filter(([v]) => !technical || v !== 'improved')
                  .map(([v, label]) => (
                    <SelectItem key={v} value={v} className="py-2">
                      {label}
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </div>
          <Card className="rounded-xl py-0">
            <CardContent>
              {!rows.length && (
                <p role="status" className="py-8 text-center text-muted-foreground">
                  آزمونی با این مشخصات پیدا نشد.
                </p>
              )}
              <Accordion type="multiple" dir="rtl">
                {rows.map((r) => (
                  <AccordionItem value={String(r.id)} key={r.id} className="border-white/10">
                    <AccordionTrigger className="items-center gap-2 py-4 hover:no-underline sm:gap-4">
                      <span className="w-5 shrink-0 text-muted-foreground">{n(r.id)}</span>
                      <span className="flex-1 text-start leading-6 sm:text-base">{r.title}</span>
                      <span className="hidden text-xs text-muted-foreground sm:inline">
                        {filters[r.category]}
                      </span>
                      <Badge
                        variant="secondary"
                        className="gap-1.5 px-2 py-1 text-[11px] sm:px-3 sm:text-xs"
                      >
                        {technical ? (
                          verdict(r.runs.every((run) => run.pass))
                        ) : (
                          <>
                            {verdict(r.runs[0].pass)}
                            <ArrowLeft />
                            {verdict(r.runs.at(-1)!.pass)}
                          </>
                        )}
                      </Badge>
                    </AccordionTrigger>
                    <AccordionContent className="pb-5 leading-7 wrap-anywhere">
                      <dl className="grid gap-x-4 gap-y-1 text-neutral-300 sm:grid-cols-[auto_1fr]">
                        {[
                          ['دسته', filters[r.category]],
                          ['شرح شغل', r.setup.job.trim() || 'خالی'],
                          ['رزومه', r.setup.resume.trim() || 'خالی'],
                          ...('level' in r.setup
                            ? [[fa.level, fa.levels[r.setup.level as keyof typeof fa.levels]]]
                            : []),
                          ['تعداد سؤال‌ها', n(r.setup.length)],
                          ...r.answers.map((a, i) => ['پاسخ ' + n(i + 1), a]),
                          ['شرط موفقیت', r.condition],
                        ].map(([label, value]) => (
                          <div key={label} className="contents">
                            <dt className="text-muted-foreground">{label}</dt>
                            <dd>{value}</dd>
                          </div>
                        ))}
                      </dl>
                      <div className={'my-4 grid gap-3 ' + (technical ? 'sm:grid-cols-3' : 'sm:grid-cols-2 lg:grid-cols-4')}>
                        {r.runs.map((run, i) => (
                          <Card key={i} size="sm" className="gap-2 bg-secondary">
                            <CardHeader className="flex flex-wrap items-center justify-between">
                              <strong>{names[i]}</strong>
                              <Badge variant={run.pass ? 'default' : 'outline'}>
                                {verdict(run.pass)}
                              </Badge>
                            </CardHeader>
                            <CardContent className="leading-7 text-neutral-300">
                              <bdi>{run.reply}</bdi>
                            </CardContent>
                          </Card>
                        ))}
                      </div>
                      <p>
                        <strong>تصمیم تیم</strong> — {r.decision}
                      </p>
                    </AccordionContent>
                  </AccordionItem>
                ))}
              </Accordion>
            </CardContent>
          </Card>
          <p className="mt-5 leading-7 text-muted-foreground">
            این آزمون‌ها با نمونه‌های ساختگی و بررسی متن پاسخ انجام شده‌اند. نتیجه، کیفیت همهٔ مصاحبه‌های
            واقعی را پیش‌بینی نمی‌کند.
          </p>
        </>
      )}
    </div>
  )
}
