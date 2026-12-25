import { useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { ChartNoAxesColumn, MessagesSquare, CircleHelp, X } from 'lucide-react'
import '@fontsource-variable/vazirmatn'
import './styles.css'
import { SetupPage } from './Setup'
import { Session } from './Interview'
import { Evaluations } from './Evaluations'

function App() {
  const [page, setPage] = useState('Practice')
  const [setup, setSetup] = useState({ job: '', resume: '', length: 6 })
  const [answers, setAnswers] = useState<string[] | null>(null)
  const help = useRef<HTMLDialogElement>(null)
  return (
    <>
      <header>
        <div className="bar row">
          <button className="brand" onClick={() => setPage('Practice')}>
            <img src="/mark.svg" alt="" width="36" height="36" />
            Rehearse
          </button>
          <nav>
            {['Practice', 'Evaluations'].map((name, i) => {
              const Icon = i ? ChartNoAxesColumn : MessagesSquare
              return (
                <button
                  key={name}
                  onClick={() => setPage(name)}
                  aria-current={page === name ? 'page' : undefined}
                >
                  <Icon size={18} />
                  {name}
                </button>
              )
            })}
          </nav>
          <button className="help" onClick={() => help.current?.showModal()}>
            <CircleHelp size={17} />
            How it works
          </button>
        </div>
      </header>
      <main hidden={page !== 'Practice'}>
        {answers === null ? (
          <SetupPage
            setup={setup}
            change={(s) => setSetup((prev) => ({ ...prev, ...s }))}
            start={() => {
              setAnswers([])
              window.scrollTo(0, 0)
            }}
          />
        ) : (
          <Session
            setup={setup}
            answers={answers}
            update={setAnswers}
            reset={() => {
              setAnswers(null)
              window.scrollTo(0, 0)
            }}
          />
        )}
      </main>
      {page === 'Evaluations' && (
        <main>
          <Evaluations />
        </main>
      )}
      <dialog ref={help} aria-labelledby="helpTitle">
        <div className="row">
          <h2 id="helpTitle">How it works</h2>
          <button aria-label="Close" onClick={() => help.current?.close()}>
            <X size={20} />
          </button>
        </div>
        <h3>1. Add your documents</h3>
        <p>
          Paste a job description and résumé in English, upload a text-based PDF or TXT file, or use
          sample data. Your text stays in this tab and clears when you reload.
        </p>
        <h3>2. Practice one question at a time</h3>
        <p>
          Choose 4, 6 or 8 questions, including follow-ups. A local text classifier and interview rules
          choose the next question. Type “rephrase” for a simpler prompt. Skipping counts toward your
          total.
        </p>
        <h3>3. Review your session</h3>
        <p>
          Download your answers and practice tips at the end. The Evaluations tab shows how the
          interviewer performed on test cases. It does not grade candidates.
        </p>
      </dialog>
    </>
  )
}
createRoot(document.getElementById('root')!).render(<App />)
