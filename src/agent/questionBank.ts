import questions from '../data/questions.json'
import type { Setup } from './index'
import { phraseMatcher } from './topics'
import { resolveRole } from './roleDetector'

export type Question = (typeof questions)[number] & { semanticScore?: number }
export type Level = 'junior' | 'mid' | 'senior'
const byId = new Map(questions.map((q) => [q.id, q]))
export const questionById = (id: string, catalog?: Question[]) =>
  catalog?.find((q) => q.id === id) ?? byId.get(id)

export function selectQuestions(setup: Setup) {
  const role = resolveRole(setup)
  if (!role) return []
  const eligible = (q: Question) => q.role === role.id && q.level === (setup.level ?? 'mid')
  const supplied = setup.catalog?.filter(eligible)
  const items: Question[] = supplied?.length ? supplied : questions.filter(eligible)
  if (!items.length) return []
  const job = phraseMatcher(setup.job),
    resume = phraseMatcher(setup.resume)
  const weight = (q: Question, matches: (term: string) => boolean) =>
    Math.max(
      0,
      ...q.skills.map((s) => {
        // The title "Python developer" must not displace a specific skill like Django.
        if (role.en.toLowerCase().startsWith(s.toLowerCase() + ' ')) return 0
        return matches(s) ? s.length : 0
      }),
    )
  // Activate semantic ranking only for complete snapshots. Never mix live and missing scores.
  const mode = items.every((q) => Number.isFinite(q.semanticScore))
    ? (setup.ranking ?? 'hybrid')
    : 'keyword'
  const ranked = items
    .map((q) => ({
      q,
      job: weight(q, job),
      resume: weight(q, resume),
      frequency: q.reported_frequency === 'Very high' ? 2 : q.reported_frequency === 'High' ? 1 : 0,
    }))
    .map((row) => {
      const { q, job, resume, frequency } = row
      const similarity = q.semanticScore ?? 0
      // Exact job skills outweigh résumé matches. Frequency breaks close semantic ties.
      const score =
        mode === 'semantic'
          ? similarity
          : similarity + 0.35 * Number(job > 0) + 0.12 * Number(resume > 0) + 0.01 * frequency
      return { ...row, score }
    })
    .sort((a, b) =>
      mode === 'keyword'
        ? b.job - a.job || b.resume - a.resume || b.frequency - a.frequency
        : b.score - a.score,
    )
    .map(({ q }) => q)
  // Move past the previous openings, retaining a reproducible order for replay.
  const offset = (setup.offset ?? 0) % ranked.length
  return ranked.slice(offset).concat(ranked.slice(0, offset))
}
