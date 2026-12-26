import { useState, useRef } from 'react'
import { beginSession, databaseEnabled, type SaveState } from './api'
import { interview } from './agent'
import { createRoot } from 'react-dom/client'
import { ChartNoAxesColumn, MessagesSquare, CircleHelp } from 'lucide-react'
import '@fontsource-variable/vazirmatn'
import './styles.css'
import type { Setup } from './agent'
import { SetupPage } from './Setup'
import { Session } from './Interview'
import { Evaluations } from './Evaluations'
import { DirectionProvider } from '@/components/ui/direction'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Dialog,
  DialogTrigger,
  DialogContent,
  DialogTitle,
  DialogHeader,
  DialogDescription,
} from '@/components/ui/dialog'
import { fa } from '@/i18n/fa'

function App() {
  const [page, setPage] = useState('practice')
  const [setup, setSetup] = useState<Setup>({ job: '', resume: '', length: 6 })
  const [answers, setAnswers] = useState<string[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [status, setStatus] = useState<SaveState>('local')
  const session = useRef<Awaited<ReturnType<typeof beginSession>> | undefined>(undefined)
  const generation = useRef(0)
  const controller = useRef<AbortController | null>(null)
  const [generating, setGenerating] = useState(false)
  function cancelGeneration() {
    controller.current?.abort()
    controller.current = null
    setGenerating(false)
  }
  function update(history: string[]) {
    cancelGeneration()
    const result = interview(setup, history)
    const active = session.current
    const saved = active?.record(result)
    setAnswers(history)
    // A clarification does not record an answer. Only a new opening can trigger a call.
    if (!active?.enabled || !saved || result.done || !result.turns.at(-1)?.followUp) return
    const turn = result.turns.length - 1
    const request = new AbortController()
    controller.current = request
    setGenerating(true)
    void active.generate(result, request.signal).then((value) => {
      if (request.signal.aborted || session.current !== active) return
      setSetup((old) => ({ ...old, generated: { ...old.generated, [turn]: value } }))
      controller.current = null
      setGenerating(false)
    })
  }
  async function start(count = 0, availableRoles = setup.availableRoles) {
    if (loading) return
    cancelGeneration()
    const current = ++generation.current
    const next: Setup = {
      ...setup,
      availableRoles,
      language: 'fa',
      catalog: undefined,
      generated: undefined,
      offset: (setup.offset ?? 0) + count,
    }
    session.current = undefined
    if (databaseEnabled) {
      setLoading(true)
      try {
        session.current = await beginSession(next, (state) => {
          if (generation.current === current) setStatus(state)
        })
        next.catalog = session.current.catalog
        setStatus('connected')
      } catch {
        setStatus('offline')
      } finally {
        setLoading(false)
      }
    }
    setSetup(next)
    setAnswers([])
    window.scrollTo(0, 0)
  }
  return (
    <DirectionProvider dir="rtl">
      <Tabs dir="rtl" value={page} onValueChange={setPage} className="min-h-dvh flex-col gap-0">
        <header className="border-b border-white/10 bg-neutral-950">
          <div className="mx-auto grid max-w-6xl grid-cols-2 items-center gap-y-3 px-5 py-4 sm:grid-cols-[1fr_auto_1fr] sm:px-9 sm:py-5">
            <Button
              variant="ghost"
              className="h-10 justify-self-start gap-2.5 px-0 text-2xl font-extrabold hover:bg-transparent"
              onClick={() => setPage('practice')}
            >
              <img src="/mark.svg" alt="" width="36" height="36" />
              {fa.brand}
            </Button>
            <TabsList
              aria-label="بخش‌های برنامه"
              className="order-last col-span-2 group-data-horizontal/tabs:h-11 w-full rounded-xl bg-card p-1 ring-1 ring-white/10 sm:order-none sm:col-span-1 sm:w-auto"
            >
              {(['practice', 'evaluations'] as const).map((key) => (
                <TabsTrigger
                  key={key}
                  value={key}
                  className="gap-2 rounded-lg px-5 text-sm dark:data-active:bg-neutral-700/70"
                >
                  {key === 'practice' ? <MessagesSquare /> : <ChartNoAxesColumn />}
                  {fa[key]}
                </TabsTrigger>
              ))}
            </TabsList>
            <Dialog>
              <DialogTrigger asChild>
                <Button variant="ghost" className="justify-self-end gap-2 text-muted-foreground">
                  <CircleHelp className="size-4.5" />
                  {fa.help}
                </Button>
              </DialogTrigger>
              <DialogContent dir="rtl" className="max-h-[85dvh] overflow-y-auto p-6 sm:max-w-lg">
                <DialogHeader>
                  <DialogTitle className="text-xl">{fa.help}</DialogTitle>
                  <DialogDescription>از آماده‌سازی تا مرور پاسخ‌ها</DialogDescription>
                </DialogHeader>
                {fa.steps.map(([title, text]) => (
                  <section key={title}>
                    <h3 className="font-bold">{title}</h3>
                    <p className="mt-1 text-sm leading-7 text-neutral-300">{text}</p>
                  </section>
                ))}
                {import.meta.env.VITE_COACH === 'true' && (
                  <p className="text-sm leading-7 text-muted-foreground">
                    برای دریافت راهنمای تجربهٔ شغلی، فقط ویژگی‌های عددی موضوع و نوع سؤال به سرویس محلی
                    فرستاده می‌شود.
                  </p>
                )}
              </DialogContent>
            </Dialog>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl px-5 pb-12 sm:px-9">
          <TabsContent value="practice" forceMount hidden={page !== 'practice'}>
            {answers === null ? (
              <SetupPage
                setup={setup}
                change={(s) => setSetup((old) => ({ ...old, ...s, offset: 0 }))}
                loading={loading}
                start={(available) => start(0, available)}
              />
            ) : (
              <Session
                setup={setup}
                answers={answers}
                status={status}
                loading={loading}
                update={update}
                generating={generating}
                enabled={!!session.current?.enabled}
                useLocal={cancelGeneration}
                retry={start}
                reset={() => {
                  cancelGeneration()
                  session.current = undefined
                  setSetup((old) => ({ ...old, generated: undefined, catalog: undefined, offset: 0 }))
                  setAnswers(null)
                  window.scrollTo(0, 0)
                }}
              />
            )}
          </TabsContent>
          <TabsContent value="evaluations">
            <Evaluations />
          </TabsContent>
        </main>
      </Tabs>
    </DirectionProvider>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
