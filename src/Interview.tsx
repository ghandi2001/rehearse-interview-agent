import {
  ArrowRight,
  ArrowDownToLine,
  ChevronDown,
  RefreshCcw,
  SkipForward,
  Check,
  ArrowLeft,
} from 'lucide-react'
import { useState, useMemo } from 'react'
import { interview, interpret, type Setup, type Turn } from './agent'
import { download } from './files'
import { Coach } from './Coach'

const tips = {
  gap: 'Connect a related skill to one concrete step you could take to learn the new one.',
  action: 'Complete the story with an observable result and who benefited.',
  impact: 'Explain how you measured the change and which part came from your work.',
  obstacle: 'Describe the decision you made under pressure and what you learned.',
  vague: 'Name a specific situation, your part in it and what changed afterward.',
  team: 'Separate the team’s result from the specific decision or task you owned.',
}
function tip(t: Turn) {
  return t.skipped
    ? 'Try this question again with a small example from a project or course.'
    : tips[interpret(t.answer!)]
}
function Transcript({ turns, review = false }: { turns: Turn[]; review?: boolean }) {
  return (
    <div className="transcript">
      {turns.map((t, i) => (
        <div key={i}>
          <strong>
            {i + 1}. {t.question}
          </strong>
          <p>{t.skipped ? 'Skipped' : t.answer}</p>
          {review && (
            <p className="tip">
              <b>Practice tip</b> {tip(t)}
            </p>
          )}
        </div>
      ))}
    </div>
  )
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
  const result = useMemo(() => interview(setup, answers), [setup, answers])
  const { turns } = result
  const next = turns.at(-1)!
  function submit(value: string) {
    if (!value.trim()) return
    update([...answers, value.trim()])
    setDraft('')
    window.scrollTo(0, 0)
  }
  if (result.done) {
    const total = turns.filter((t) => !t.skipped).length
    const transcript = turns
      .map(
        (t, i) =>
          i +
          1 +
          '. ' +
          t.question +
          '\n' +
          (t.skipped ? 'Skipped' : t.answer) +
          '\nPractice tip — ' +
          tip(t),
      )
      .join('\n\n')
    return (
      <div className="session">
        <section className="hero">
          <div className="eyebrow">
            <Check size={16} />
            SESSION REVIEW
          </div>
          <h1>Interview complete</h1>
          <p>
            You answered {total} of {setup.length} questions.
          </p>
        </section>
        <div className="row heading">
          <h2>Review your answers</h2>
          {!!turns.length && (
            <button className="link" onClick={() => download('rehearse-review.txt', transcript)}>
              <ArrowDownToLine size={16} />
              Download review
            </button>
          )}
        </div>
        {turns.length ? (
          <section className="card">
            <Transcript review turns={turns} />
          </section>
        ) : (
          <p>You ended this interview before submitting an answer.</p>
        )}
        <div className="row settings">
          <button className="link" onClick={reset}>
            <ArrowLeft size={16} />
            Edit setup
          </button>
          <button className="primary" onClick={() => update([])}>
            <RefreshCcw size={16} />
            Practice again
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="session live">
      <div className="row">
        <strong>
          Question {turns.length} of {setup.length}
        </strong>
        <button className="link" onClick={() => submit('End interview')}>
          End interview
        </button>
      </div>
      <div className="track">
        <div style={{ width: (100 * turns.length) / setup.length + '%' }} />
      </div>
      <section className="card conversation">
        <div className="speaker">
          <img src="/mark.svg" alt="" width="34" />
          Interviewer <span className="badge">{next.followUp ? 'Follow-up' : next.topic}</span>
        </div>
        <h2 aria-live="polite">{next.question}</h2>
        {import.meta.env.VITE_COACH === 'true' && (
          <Coach key={turns.length + next.question} turn={next} />
        )}
        <textarea
          key={turns.length}
          autoFocus
          aria-label="Your answer"
          value={draft}
          placeholder="Type your answer here…"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) submit(draft)
          }}
          maxLength={10000}
        />
        <div className="row">
          <button className="link" onClick={() => submit('skip')}>
            <SkipForward size={16} />
            Skip question
          </button>
          <button className="primary" disabled={!draft.trim()} onClick={() => submit(draft)}>
            {turns.length === setup.length ? 'Finish interview' : 'Submit answer'}
            <ArrowRight size={17} />
          </button>
        </div>
      </section>
      {turns.length > 1 && (
        <details className="card history">
          <summary>
            Previous answers <ChevronDown size={17} />
          </summary>
          <Transcript turns={turns.slice(0, -1)} />
        </details>
      )}
    </div>
  )
}
