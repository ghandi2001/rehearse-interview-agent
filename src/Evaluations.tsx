import { useState } from 'react'
import results from '../eval/results.fa.json'
import log from '../eval/DECISIONS.fa.md?raw'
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

const names = ['نسخهٔ اولیه', 'بررسی رزومه', 'پیگیری پاسخ']
const filters: Record<string, string> = {
  all: 'همهٔ آزمون‌ها',
  Routine: 'معمولی',
  Ambiguous: 'مبهم',
  Edge: 'مرزی',
  improved: 'بهبود یافته',
}
const verdict = (pass: boolean) => (pass ? 'موفق' : 'ناموفق')
export function Evaluations() {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('all')
  const rows = results.filter(
    (r) =>
      (filter === 'all' ||
        filter === r.category ||
        (filter === 'improved' && !r.runs[0].pass && r.runs[2].pass)) &&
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
          onClick={() => download('گزارش-ارزیابی.md', log)}
        >
          <ArrowDownToLine />
          دانلود گزارش
        </Button>
      </div>
      <p className="mt-3 leading-7 text-muted-foreground sm:text-base">
        پاسخ‌های سه نسخهٔ مصاحبه‌گر را در {n(results.length)} آزمون فارسی مقایسه کنید. برای دیدن دلیل هر
        تغییر، روی عنوان آزمون بزنید.
      </p>
      <div className="mt-7 grid grid-cols-3 gap-2 sm:gap-5">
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
          <SelectTrigger aria-label="فیلتر آزمون‌ها" className="w-32 data-[size=default]:h-10 sm:w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent dir="rtl" position="popper" align="end">
            {Object.entries(filters).map(([v, label]) => (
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
                    {verdict(r.runs[0].pass)}
                    <ArrowLeft />
                    {verdict(r.runs[2].pass)}
                  </Badge>
                </AccordionTrigger>
                <AccordionContent className="pb-5 leading-7 wrap-anywhere">
                  <dl className="grid gap-x-4 gap-y-1 text-neutral-300 sm:grid-cols-[auto_1fr]">
                    {[
                      ['دسته', filters[r.category]],
                      ['شرح شغل', r.setup.job.trim() || 'خالی'],
                      ['رزومه', r.setup.resume.trim() || 'خالی'],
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
                  <div className="my-4 grid gap-3 sm:grid-cols-3">
                    {r.runs.map((run, i) => (
                      <Card key={i} size="sm" className="gap-2 bg-secondary">
                        <CardHeader className="flex flex-wrap items-center justify-between">
                          <strong>{names[i]}</strong>
                          <Badge variant={run.pass ? 'default' : 'outline'}>{verdict(run.pass)}</Badge>
                        </CardHeader>
                        <CardContent className="leading-7 text-neutral-300">{run.reply}</CardContent>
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
    </div>
  )
}
