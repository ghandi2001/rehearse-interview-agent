import {
  ArrowRight,
  ArrowDownToLine,
  RefreshCcw,
  SkipBack,
  Check,
  ArrowLeft,
  Lightbulb,
} from 'lucide-react'
import { useState, useMemo } from 'react'
import { interview, interpret, type Setup, type Turn } from './agent'
import { download } from './files'
import { Coach } from './Coach'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardContent, CardTitle } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'
import { Badge } from '@/components/ui/badge'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Accordion, AccordionItem, AccordionTrigger, AccordionContent } from '@/components/ui/accordion'
import { sessionText as t } from '@/i18n/fa'
import { faNumber as n } from '@/lib/persian'

function tip(turn: Turn) {
  return t.tips[turn.skipped ? 'skipped' : interpret(turn.answer!)]
}

export function Session({
  setup,
  answers,
  update,
  reset,
}: {
  setup: Setup
  answers: string[]
  update: (a: string[]) => void
  reset: () => void
}) {
  const [draft, setDraft] = useState('')
  const { turns, done } = useMemo(
    () => interview({ ...setup, language: 'fa' }, answers),
    [setup, answers],
  )
  function submit(value: string) {
    if (!value.trim()) return
    update([...answers, value.trim()])
    setDraft('')
    window.scrollTo(0, 0)
  }
  const previous = done ? turns : turns.slice(0, -1)
  const transcript = previous.map((turn, i) => (
    <section
      key={i}
      className="space-y-3 border-white/10 py-5 leading-7 wrap-anywhere not-last:border-b"
    >
      <h3 className="text-base font-semibold">
        {n(i + 1)}. {turn.question}
      </h3>
      <p dir="auto" className="mb-0! whitespace-pre-wrap text-neutral-300">
        {turn.skipped ? t.skipped : turn.answer}
      </p>
      {done && (
        <Alert role="note" className="bg-secondary">
          <Lightbulb />
          <AlertTitle>{t.practiceTip}</AlertTitle>
          <AlertDescription className="text-neutral-300">{tip(turn)}</AlertDescription>
        </Alert>
      )}
    </section>
  ))
  if (done) {
    const total = turns.filter((turn) => !turn.skipped).length
    const report = turns
      .map(
        (turn, i) =>
          n(i + 1) +
          '. ' +
          turn.question +
          '\n' +
          (turn.skipped ? t.skipped : turn.answer) +
          '\n' +
          t.practiceTip +
          ' — ' +
          tip(turn),
      )
      .join('\n\n')
    return (
      <div className="mx-auto max-w-3xl pt-10">
        <Badge variant="outline" className="mb-3 gap-1.5 px-3 py-1">
          <Check />
          پایان جلسه
        </Badge>
        <h1 className="text-2xl font-bold sm:text-3xl">{t.complete}</h1>
        <p className="mt-2 text-base text-muted-foreground">
          به {n(total)} سؤال از {n(setup.length)} سؤال پاسخ دادید.
        </p>
        {turns.length ? (
          <Card className="mt-7 gap-0 rounded-2xl sm:[--card-spacing:1.5rem]">
            <CardHeader className="flex items-center justify-between border-b border-white/10">
              <CardTitle>{t.review}</CardTitle>
              <Button variant="outline" onClick={() => download('گزارش-مصاحبه.txt', report)}>
                <ArrowDownToLine />
                {t.download}
              </Button>
            </CardHeader>
            <CardContent>{transcript}</CardContent>
          </Card>
        ) : (
          <p className="my-8">{t.empty}</p>
        )}
        <div className="mt-5 flex items-center justify-between gap-2">
          <Button variant="ghost" onClick={reset}>
            <ArrowRight />
            {t.edit}
          </Button>
          <Button
            size="lg"
            onClick={() => {
              update([])
              window.scrollTo(0, 0)
            }}
          >
            <RefreshCcw />
            {t.retry}
          </Button>
        </div>
      </div>
    )
  }
  const next = turns.at(-1)!
  const status = 'سؤال ' + n(turns.length) + ' از ' + n(setup.length)
  return (
    <div className="mx-auto max-w-3xl pt-8 sm:pt-14">
      <div className="flex items-center justify-between">
        <strong className="text-base">{status}</strong>
        <Button variant="ghost" className="text-muted-foreground" onClick={() => submit('پایان مصاحبه')}>
          {t.finish}
        </Button>
      </div>
      <Progress
        aria-label={status}
        className="mt-3 mb-7 h-1.5"
        value={(100 * turns.length) / setup.length}
      />
      <Card className="gap-6 rounded-2xl [--card-spacing:1.25rem] sm:[--card-spacing:2rem]">
        <CardHeader className="gap-5">
          <div className="flex items-center gap-2.5 text-base font-semibold">
            <img alt="" src="/mark.svg" width="32" height="32" />
            {t.interviewer}
            <Badge variant="secondary" className="px-3 py-1 text-neutral-300">
              <bdi>{next.followUp ? t.follow : next.topic}</bdi>
            </Badge>
          </div>
          <h1
            className="text-xl leading-[1.9] font-bold sm:text-2xl sm:leading-[1.85]"
            aria-live="polite"
          >
            {next.question}
          </h1>
          {import.meta.env.VITE_COACH === 'true' && (
            <Coach key={turns.length + next.question} turn={next} />
          )}
        </CardHeader>
        <CardContent>
          <Label htmlFor="answer" className="sr-only">
            {t.answer}
          </Label>
          <Textarea
            id="answer"
            dir={draft ? 'auto' : 'rtl'}
            key={turns.length}
            autoFocus
            className="h-48 resize-none rounded-xl border-white/10 p-4 leading-7 md:text-base dark:bg-neutral-800"
            value={draft}
            placeholder={t.placeholder}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault()
                submit(draft)
              }
            }}
            maxLength={10000}
          />
          <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
            <Button variant="ghost" className="px-1 text-neutral-300" onClick={() => submit('بعدی')}>
              <SkipBack />
              {t.skip}
            </Button>
            <Button
              onClick={() => submit(draft)}
              disabled={!draft.trim()}
              className="h-11 gap-3 px-5 font-semibold"
            >
              {turns.length === setup.length ? t.submitLast : t.submit}
              <ArrowLeft />
            </Button>
          </div>
        </CardContent>
      </Card>
      {!!previous.length && (
        <Accordion
          type="single"
          collapsible
          className="mt-5 rounded-xl bg-card px-5 ring-1 ring-white/10"
        >
          <AccordionItem value="history">
            <AccordionTrigger className="items-center py-4">{t.history}</AccordionTrigger>
            <AccordionContent>{transcript}</AccordionContent>
          </AccordionItem>
        </Accordion>
      )}
    </div>
  )
}
