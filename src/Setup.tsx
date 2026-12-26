import { resolveRole, roles } from './agent/roleDetector'
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select'
import { databaseEnabled, fetchRoles, lastProgress } from './api'
import { useRef, useState, useMemo, useEffect } from 'react'
import {
  ArrowLeft,
  BriefcaseBusiness,
  FileText,
  LockKeyhole,
  Upload,
  WandSparkles,
  X,
  ListOrdered,
  Undo2,
} from 'lucide-react'
import type { Setup } from './agent'
import { readDocument } from './files'
import { fa } from '@/i18n/fa'
import { faNumber } from '@/lib/persian'
import { Card, CardHeader, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { Separator } from '@/components/ui/separator'

type Field = 'job' | 'resume'
export function SetupPage({
  setup,
  change,
  start,
  loading,
}: {
  setup: Setup
  change: (s: Partial<Setup>) => void
  loading: boolean
  start: (available: typeof roles) => void
}) {
  const [last, setLast] = useState<Awaited<ReturnType<typeof lastProgress>>>()
  const [fallback, setFallback] = useState(false)
  const [available, setAvailable] = useState(setup.availableRoles ?? roles)
  useEffect(() => {
    if (!databaseEnabled) return
    let active = true
    fetchRoles()
      .then((list) => {
        if (active) setAvailable(list)
      })
      .catch(() => {
        if (active) setFallback(true)
      })
    lastProgress()
      .then((progress) => {
        if (active) setLast(progress)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])
  const technical = setup.mode === 'technical'
  const role = useMemo(
    () => (technical ? resolveRole({ ...setup, availableRoles: available }) : undefined),
    [technical, setup, available],
  )
  const job = useRef<HTMLInputElement>(null),
    resume = useRef<HTMLInputElement>(null)
  const refs = { job, resume }
  const [validate, setValidate] = useState(false)
  const [pending, setPending] = useState<Field | null>(null)
  const [errors, setErrors] = useState({ job: '', resume: '' })
  const [previous, setPrevious] = useState<typeof fa.sample>()
  const sample = setup.job === fa.sample.job && setup.resume === fa.sample.resume
  function example() {
    if (sample) {
      change(previous ?? { job: '', resume: '' })
      setPrevious(undefined)
    } else {
      setPrevious({ job: setup.job, resume: setup.resume })
      change(fa.sample)
    }
    setValidate(false)
    setErrors({ job: '', resume: '' })
  }
  async function upload(field: Field, file?: File) {
    if (!file) return
    setPending(field)
    setErrors((old) => ({ ...old, [field]: '' }))
    try {
      change({ [field]: await readDocument(file) })
    } catch (e) {
      setErrors((old) => ({ ...old, [field]: (e as Error).message }))
    } finally {
      setPending(null)
    }
  }
  return (
    <fieldset disabled={loading} inert={loading} className="min-w-0">
      <section className="flex items-center justify-between gap-5 pt-9 pb-7 sm:pt-14 sm:pb-10">
        <div>
          <h1 className="text-3xl leading-relaxed font-extrabold sm:text-[2.4rem]">{fa.title}</h1>
          <p className="mt-2 max-w-lg text-balance text-sm leading-7 text-neutral-400 sm:text-base sm:leading-8">
            {technical ? fa.technicalIntro : fa.subtitle}
          </p>
        </div>
        <div
          aria-hidden="true"
          dir="ltr"
          className="hidden h-28 w-[39%] items-center justify-between [mask-image:linear-gradient(to_right,transparent,black_22%,black_76%,transparent)] md:flex"
        >
          {Array.from({ length: 89 }, (_, i) => {
            const peak = (center: number, width: number) => Math.exp(-(((i - center) / width) ** 2))
            const h =
              3 +
              (peak(16, 6) * 29 +
                peak(34, 5) * 53 +
                peak(47, 7) * 98 +
                peak(66, 4) * 38 +
                peak(74, 7) * 15) *
                (0.38 + 0.62 * Math.abs(Math.cos(i * 1.93)))
            return (
              <Separator
                key={i}
                orientation="vertical"
                className="rounded-full bg-gradient-to-b from-neutral-600 via-neutral-200 to-neutral-600 data-vertical:w-[.56%] data-vertical:self-center"
                style={{ height: h, opacity: 0.45 + h / 190 }}
              />
            )
          })}
        </div>
      </section>
      {last && (
        <p className="mb-5 text-sm leading-7 text-neutral-400">
          {fa.previous} —{' '}
          {available.find((r) => r.id === last.role)?.fa ??
            (last.mode === 'technical' ? fa.technical : fa.experience)}{' '}
          · {faNumber(last.answers.filter((a) => !a.skipped).length)} {fa.answered} ·{' '}
          {last.finished_at ? fa.completed : fa.unfinished}
        </p>
      )}
      {fallback && technical && <p className="mb-4 text-sm text-neutral-400">{fa.localRoles}</p>}
      <div className="mb-4 flex items-center justify-between gap-2">
        <h2 className="text-base font-bold sm:text-xl">{fa.setup}</h2>
        <Button
          variant="ghost"
          disabled={!!pending}
          className="gap-2 px-1 text-xs text-neutral-300 sm:text-sm"
          onClick={example}
        >
          {sample ? <Undo2 /> : <WandSparkles />}
          {sample ? fa.undo : fa.example}
        </Button>
      </div>
      <div className="mb-5 flex flex-wrap items-end gap-4">
        <div className="grid w-full gap-2 sm:w-auto">
          <Label id="mode-label">{fa.mode}</Label>
          <ToggleGroup
            type="single"
            dir="rtl"
            aria-labelledby="mode-label"
            spacing={1}
            className="w-full rounded-xl bg-card p-1 ring-1 ring-white/10"
            value={setup.mode ?? 'practice'}
            onValueChange={(v) => {
              if (v === 'technical' || v === 'practice') {
                change({ mode: v })
                setValidate(false)
              }
            }}
          >
            {(['practice', 'technical'] as const).map((v) => (
              <ToggleGroupItem
                key={v}
                value={v}
                className="h-9 flex-1 rounded-lg px-5 text-neutral-400 data-[state=on]:bg-neutral-700 data-[state=on]:text-white"
              >
                {v === 'practice' ? fa.experience : fa.technical}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        {technical && (
          <>
            <div className="grid min-w-0 grow gap-2">
              <Label htmlFor="role">{fa.role}</Label>
              <Select
                dir="rtl"
                value={setup.role ?? 'auto'}
                onValueChange={(v) => change({ role: v === 'auto' ? undefined : v })}
              >
                <SelectTrigger
                  id="role"
                  aria-label={fa.role}
                  aria-invalid={validate && !role}
                  className="w-full rounded-xl data-[size=default]:h-11"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent dir="rtl" position="popper" className="max-h-72">
                  <SelectItem value="auto">{fa.auto}</SelectItem>
                  {available.map((item) => (
                    <SelectItem key={item.id} value={item.id}>
                      {item.fa}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grow gap-2">
              <Label htmlFor="level">{fa.level}</Label>
              <Select
                dir="rtl"
                value={setup.level ?? 'mid'}
                onValueChange={(v) => change({ level: v as Setup['level'] })}
              >
                <SelectTrigger
                  id="level"
                  aria-label={fa.level}
                  className="w-full rounded-xl data-[size=default]:h-11"
                >
                  <SelectValue />
                </SelectTrigger>
                <SelectContent dir="rtl" position="popper">
                  {Object.entries(fa.levels).map(([v, label]) => (
                    <SelectItem key={v} value={v}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <p className="w-full text-sm leading-7 text-neutral-400" aria-live="polite">
              {role && !setup.role && (
                <strong className="me-3 text-neutral-100">
                  {fa.detected} — {role.fa}
                </strong>
              )}
              {fa.optional}
            </p>
            {validate && !role && (
              <Alert variant="destructive">
                <AlertDescription>{fa.missingRole}</AlertDescription>
              </Alert>
            )}
          </>
        )}
      </div>
      <div className="grid gap-5 md:grid-cols-2">
        {(['job', 'resume'] as const).map((field) => {
          const Icon = field === 'job' ? BriefcaseBusiness : FileText
          const value = setup[field],
            error = errors[field] || (validate && !technical && !value.trim() ? fa.required[field] : '')
          return (
            <Card
              key={field}
              className="min-w-0 rounded-2xl [--card-spacing:1.125rem] sm:[--card-spacing:1.5rem]"
            >
              <CardHeader className="flex items-center justify-between">
                <Label className="gap-3 text-base font-semibold sm:text-lg" htmlFor={field}>
                  <span className="grid size-10 place-items-center rounded-xl bg-neutral-800 ring-1 ring-white/10">
                    <Icon size={20} strokeWidth={1.7} />
                  </span>
                  {fa[field]}
                </Label>
                <Button
                  variant="outline"
                  aria-label={fa.upload + ' ' + fa[field]}
                  disabled={!!pending}
                  onClick={() => refs[field].current?.click()}
                  className="h-9 gap-2 px-3 text-xs sm:text-sm"
                >
                  <Upload />
                  {pending === field ? fa.reading : fa.upload}
                </Button>
                <Input
                  ref={refs[field]}
                  aria-label={fa[field]}
                  type="file"
                  accept=".pdf,.txt"
                  className="hidden"
                  onChange={(e) => {
                    upload(field, e.target.files?.[0])
                    e.target.value = ''
                  }}
                />
              </CardHeader>
              <CardContent>
                <Textarea
                  id={field}
                  dir={value ? 'auto' : 'rtl'}
                  className={
                    'resize-none rounded-xl border-white/10 p-4 leading-7 placeholder:text-neutral-400 dark:bg-neutral-800 ' +
                    (technical ? 'h-24' : 'h-36 md:h-[clamp(10rem,22vh,16rem)]')
                  }
                  disabled={pending === field}
                  placeholder={fa.placeholders[field]}
                  value={value}
                  aria-invalid={!!error}
                  maxLength={50000}
                  onChange={(e) => {
                    setErrors((old) => ({ ...old, [field]: '' }))
                    change({ [field]: e.target.value })
                  }}
                />
                <div className="mt-3 flex h-5 items-center justify-between text-xs text-muted-foreground">
                  {value ? (
                    <Button
                      variant="ghost"
                      size="xs"
                      className="h-6 px-0"
                      disabled={pending === field}
                      onClick={() => {
                        change({ [field]: '' })
                        setErrors((old) => ({ ...old, [field]: '' }))
                      }}
                    >
                      <X />
                      {fa.clear}
                    </Button>
                  ) : (
                    <span>
                      فایل <bdi>PDF</bdi> یا <bdi>TXT</bdi>
                    </span>
                  )}
                  <span>
                    {faNumber(value.length)} {fa.chars}
                  </span>
                </div>
                {error && (
                  <Alert variant="destructive" className="mt-3">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                )}
              </CardContent>
            </Card>
          )
        })}
      </div>
      {databaseEnabled && (
        <Card className="mt-6 gap-3 rounded-2xl">
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <Label id="generation-label">{fa.aiOption}</Label>
              <ToggleGroup type="single" dir="rtl" aria-labelledby="generation-label"
                aria-describedby="generation-privacy" className="rounded-xl bg-neutral-950 p-1"
                value={setup.ai ? 'openai' : 'local'}
                onValueChange={(value) => { if (value) change({ ai: value === 'openai' }) }}>
                <ToggleGroupItem value="local" className="rounded-lg px-4 data-[state=on]:bg-neutral-700">
                  {fa.localMode}
                </ToggleGroupItem>
                <ToggleGroupItem value="openai" className="rounded-lg px-4 data-[state=on]:bg-neutral-700">
                  OpenAI
                </ToggleGroupItem>
              </ToggleGroup>
            </div>
            <p id="generation-privacy" className="text-sm leading-7 text-neutral-300">{fa.aiPrivacy}</p>
          </CardContent>
        </Card>
      )}
      <div className="mt-7 flex flex-col items-center justify-between gap-6 sm:flex-row">
        <div className="flex items-center gap-2.5 text-sm font-medium">
          <ListOrdered size={19} className="text-neutral-400" />
          {fa.count}
          <ToggleGroup
            type="single"
            dir="rtl"
            aria-label={fa.count}
            className="ms-2 rounded-xl bg-card p-1 ring-1 ring-white/10"
            spacing={1}
            value={String(setup.length)}
            onValueChange={(v) => {
              if (v) change({ length: Number(v) })
            }}
          >
            {[4, 6, 8].map((n) => (
              <ToggleGroupItem
                key={n}
                value={String(n)}
                className="h-8 w-11 rounded-lg text-base text-muted-foreground data-[state=on]:bg-neutral-700 data-[state=on]:text-white"
              >
                {faNumber(n)}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>
        <Button
          className="h-12 w-full gap-6 rounded-xl px-6 text-base font-bold sm:w-auto"
          disabled={!!pending}
          onClick={() => {
            if (technical && !role) {
              setValidate(true)
              document.getElementById('role')?.focus()
            } else if (!technical && (!setup.job.trim() || !setup.resume.trim())) {
              setValidate(true)
              document.getElementById(!setup.job.trim() ? 'job' : 'resume')?.focus()
            } else start(available)
          }}
        >
          {loading ? fa.loadingSession : fa.start}
          <ArrowLeft className="size-5" />
        </Button>
      </div>
      <p className="mt-9 flex items-center justify-center gap-2 text-xs text-neutral-400 sm:text-sm">
        <LockKeyhole className="shrink-0" size={15} />
        {databaseEnabled ? fa.databasePrivacy : fa.privacy}
      </p>
    </fieldset>
  )
}
