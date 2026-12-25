import { useState } from 'react'
import results from '../eval/results.json'
import log from '../eval/DECISIONS.md?raw'
import { download } from './files'
import { ArrowDownToLine, ChevronDown, Search } from 'lucide-react'

const versions = ['Baseline', 'Résumé evidence', 'Adaptive follow-ups']
export function Evaluations() {
  const [query, setQuery] = useState('')
  const [filter, setFilter] = useState('All cases')
  const rows = results.filter(
    (r) =>
      (filter === 'All cases' ||
        filter === r.category ||
        (filter === 'Improved' && !r.runs[0].pass && r.runs[2].pass)) &&
      (
        r.id +
        ' ' +
        r.title +
        ' ' +
        r.condition +
        ' ' +
        r.setup.job +
        ' ' +
        r.setup.resume +
        ' ' +
        r.answers.join(' ')
      )
        .toLowerCase()
        .includes(query.toLowerCase()),
  )
  return (
    <div className="eval">
      <div className="row">
        <h1>Evaluations</h1>
        <button className="upload" onClick={() => download('decision-log.md', log)}>
          <ArrowDownToLine size={16} />
          Decision log
        </button>
      </div>
      <p>
        Three versions, {results.length} practice cases. Expand a case to compare the replies and see
        what changed.
      </p>
      <div className="scores">
        {versions.map((name, i) => {
          const count = results.filter((r) => r.runs[i].pass).length
          return (
            <section className="card" key={name}>
              <strong>{name}</strong>
              <h2>
                {count} <small>/ {results.length} passed</small>
              </h2>
              <div className="track">
                <div style={{ width: (100 * count) / results.length + '%' }} />
              </div>
            </section>
          )
        })}
      </div>
      <div className="row tools">
        <label>
          <Search size={17} />
          <input
            aria-label="Search cases"
            placeholder="Search cases"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select aria-label="Filter cases" value={filter} onChange={(e) => setFilter(e.target.value)}>
          {['All cases', 'Routine', 'Ambiguous', 'Edge', 'Improved'].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
      </div>
      <section className="card cases">
        {!rows.length && <p>No cases match your search.</p>}
        {rows.map((r) => (
          <details key={r.id}>
            <summary>
              <span className="number">{String(r.id).padStart(2, '0')}</span>
              <strong>{r.title}</strong>
              <small>{r.category}</small>
              <span className="badge">
                {r.runs[0].pass ? 'Pass' : 'Fail'} → {r.runs[2].pass ? 'Pass' : 'Fail'}
              </span>
              <ChevronDown size={17} />
            </summary>
            <div className="evidence">
              <p>
                <b>Job</b> {r.setup.job.trim() || 'Empty'}
              </p>
              <p>
                <b>Résumé</b> {r.setup.resume.trim() || 'Empty'}
              </p>
              <p>
                <b>Question limit</b> {r.setup.length}
              </p>
              {r.answers.map((a, i) => (
                <p key={i}>
                  <b>Answer {i + 1}</b> {a.trim() || 'Blank'}
                </p>
              ))}
              <p>
                <b>Pass condition</b> {r.condition}
              </p>
              {r.runs.map((run, i) => (
                <blockquote key={i}>
                  <b>
                    {versions[i]} ·{' '}
                    <span className={run.pass ? 'pass' : 'fail'}>{run.pass ? 'Pass' : 'Fail'}</span>
                  </b>
                  <br />
                  {run.reply}
                </blockquote>
              ))}
              <p>
                <b>Decision</b> {r.decision}
              </p>
            </div>
          </details>
        ))}
      </section>
      <p>
        These are automated wording checks on synthetic examples used during development. Unfamiliar
        roles and mixed answers can still lead to generic questions.
      </p>
    </div>
  )
}
