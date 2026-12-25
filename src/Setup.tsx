import { useRef, useState } from 'react'
import {
  ArrowRight,
  BriefcaseBusiness,
  FileText,
  LockKeyhole,
  Upload,
  WandSparkles,
  X,
  ListOrdered,
  Sparkles,
} from 'lucide-react'
import type { Setup } from './agent'
import { readDocument } from './files'

const sample = {
  job: 'Product Designer\n\nWe’re looking for a product designer to lead user research and turn customer insights into intuitive experiences. You’ll prototype in Figma, run usability testing and maintain our design systems.',
  resume:
    'Alex Morgan · Product Designer\n\nLed user research for a mobile banking app with 50,000 active users. Built interactive prototypes in Figma and collaborated with engineers to improve onboarding. Previously designed dashboards for a small analytics team.',
}

function DocumentBox({
  field,
  value,
  onChange,
  invalid,
  onLoading,
}: {
  field: 'job' | 'resume'
  value: string
  onChange: (s: string) => void
  invalid: boolean
  onLoading: (loading: boolean) => void
}) {
  const file = useRef<HTMLInputElement>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const job = field === 'job'
  const Icon = job ? BriefcaseBusiness : FileText
  const label = job ? 'Job description' : 'Your résumé'
  async function upload(f?: File) {
    if (!f) return
    setLoading(true)
    onLoading(true)
    setError('')
    try {
      onChange(await readDocument(f))
    } catch (e) {
      setError((e as Error).message)
    } finally {
      setLoading(false)
      onLoading(false)
    }
  }
  return (
    <section className={'document card ' + field}>
      <div className="row">
        <label htmlFor={field}>
          <span className="tile">
            <Icon size={20} />
          </span>
          {label}
        </label>
        <button
          className="upload"
          disabled={loading}
          onClick={() => file.current?.click()}
          aria-label={'Upload ' + label.toLowerCase()}
        >
          <Upload size={15} />
          {loading ? 'Reading…' : 'Upload'}
        </button>
        <input
          ref={file}
          type="file"
          accept=".pdf,.txt"
          hidden
          onChange={(e) => {
            upload(e.target.files?.[0])
            e.target.value = ''
          }}
        />
      </div>
      <div className={'editor ' + (invalid ? 'invalid' : '')}>
        <textarea
          id={field}
          disabled={loading}
          placeholder={job ? 'Paste the job description here…' : 'Paste your résumé here…'}
          value={value}
          aria-invalid={invalid}
          maxLength={50000}
          onChange={(e) => {
            setError('')
            onChange(e.target.value)
          }}
        />
        <div className="row meta">
          <span>
            {value ? (
              <button
                onClick={() => {
                  onChange('')
                  setError('')
                }}
                disabled={loading}
              >
                <X size={14} />
                Clear
              </button>
            ) : (
              'PDF or TXT'
            )}
          </span>
          <span>{value.length.toLocaleString('en-US')} characters</span>
        </div>
      </div>
      {(error || invalid) && (
        <div className="error" role="alert">
          {error || 'Add ' + (job ? 'the job description' : 'your résumé') + ' to continue.'}
        </div>
      )}
    </section>
  )
}

export function SetupPage({
  setup,
  change,
  start,
}: {
  setup: Setup
  change: (s: Partial<Setup>) => void
  start: () => void
}) {
  const [validate, setValidate] = useState(false)
  const [pending, setPending] = useState(0)
  const [previous, setPrevious] = useState<typeof sample>()
  const usingSample = setup.job === sample.job && setup.resume === sample.resume
  function example() {
    if (usingSample) {
      change(previous ?? { job: '', resume: '' })
      setPrevious(undefined)
    } else {
      setPrevious({ job: setup.job, resume: setup.resume })
      change(sample)
    }
    setValidate(false)
  }
  return (
    <>
      <section className="hero">
        <div className="eyebrow">
          <Sparkles size={16} />
          AI MOCK INTERVIEW
        </div>
        <h1>Practice your interview</h1>
        <p>
          Get personalized questions and follow-ups based on the
          <br className="wide" /> role and your experience.
        </p>
      </section>
      <div className="row heading">
        <h2>Interview setup</h2>
        <button className="link" disabled={!!pending} onClick={example}>
          <WandSparkles size={16} />
          {usingSample ? 'Undo sample' : 'Use sample data'}
        </button>
      </div>
      <div className="fields">
        {(['job', 'resume'] as const).map((field) => (
          <DocumentBox
            key={field}
            field={field}
            value={setup[field]}
            invalid={validate && !setup[field].trim()}
            onChange={(v) => change({ [field]: v })}
            onLoading={(b) => setPending((n) => n + (b ? 1 : -1))}
          />
        ))}
      </div>
      <div className="settings row">
        <div className="length">
          <ListOrdered size={19} /> <span>Questions</span>
          <div className="seg" role="group" aria-label="Number of questions">
            {[4, 6, 8].map((n) => (
              <button key={n} aria-pressed={setup.length === n} onClick={() => change({ length: n })}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <button
          className="primary"
          disabled={!!pending}
          onClick={() => {
            if (!setup.job.trim() || !setup.resume.trim()) {
              setValidate(true)
              document.getElementById(!setup.job.trim() ? 'job' : 'resume')?.focus()
            } else start()
          }}
        >
          Start interview <ArrowRight size={19} />
        </button>
      </div>
      <p className="privacy">
        <LockKeyhole size={14} />
        Your documents stay on this device.
      </p>
    </>
  )
}
