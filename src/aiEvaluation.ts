import report from '../eval/ai.results.json'
import { faNumber, normalize } from './lib/persian'
import { fa } from './i18n/fa'

type DisplayCase = {
  id: string
  title: string
  decision: string
  target: string
  focus?: string
  category: string
  pass: boolean
  trials: {
    label: string
    expected: string
    question: string
    feedback?: string
    offered?: { question: string; feedback: string }
    status: number | null
    browser: boolean | null
    installed: boolean
    calls: number
    expectedCalls: number
    failures: string[]
    pass: boolean
  }[]
}
export const aiReport = report
export const categoryName = (id: string) => report.byCategory.find((row) => row.id === id)?.title ?? ''
export const portion = (row: { passed: number; total: number }) =>
  row.total ? faNumber(row.passed) + ' از ' + faNumber(row.total) : fa.aiEvaluation.unavailable

export function aiRows(query: string, category: string, status: string, rows: DisplayCase[] = report.cases) {
  const term = normalize(query)
  return rows.filter((c) =>
    (category === 'all' || category === c.category) &&
    (status === 'all' || c.pass === (status === 'passed')) &&
    normalize([c.id, c.title, categoryName(c.category), c.decision, c.target, c.focus,
      ...c.trials.flatMap((r) => [r.label, r.expected, r.question, r.feedback, r.offered?.question,
        r.offered?.feedback, ...r.failures])].join(' ')).includes(term))
}
