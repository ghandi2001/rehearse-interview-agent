import { generationFields, validated } from './agent/generation'
import { semanticSkills } from './agent/semanticSkills'
import type { Setup, Result, Turn } from './agent'
import { resolveRole, type Role } from './agent/roleDetector'
import { questionById, type Question } from './agent/questionBank'
import { technicalFeedback } from './agent/technicalFeedback'

export const databaseEnabled = import.meta.env?.VITE_DATABASE === 'true'
type Access = { id: string; token: string; generationEnabled?: boolean }
type Progress = {
  mode: string
  role: string | null
  length: number
  answers: { skipped: boolean }[]
  finished_at: string | null
}
const storageKey = 'rehearse:last-session'
async function request<T>(path: string, body?: object, token?: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch('/api/' + path, {
    method: body ? 'POST' : 'GET',
    headers: {
      ...(body ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    signal: signal ?? AbortSignal.timeout(3500),
    cache: 'no-store',
  })
  if (!response.ok) throw Error('API ' + response.status)
  return response.json()
}
export async function fetchRoles() {
  const roles = await request<Role[]>('roles')
  if (
    !Array.isArray(roles) ||
    !roles.length ||
    roles.some((r) => !r.id || !r.fa || !r.en || !Array.isArray(r.aliases) || !r.skills?.length)
  )
    throw Error('Invalid roles')
  return roles
}
export async function lastProgress() {
  const raw = sessionStorage.getItem(storageKey)
  if (!raw) return
  const { id, token }: Access = JSON.parse(raw)
  if (!/^[a-f0-9-]{36}$/.test(id) || !/^[a-f0-9]{64}$/.test(token)) return
  return request<Progress>('interviews/' + id, undefined, token)
}

// Explicit allowlists keep private setup documents and free text out of every request.
export function sessionFields(setup: Setup) {
  const technical = setup.mode === 'technical'
  return {
    mode: setup.mode ?? 'practice',
    role: technical ? resolveRole(setup)?.id : null,
    level: technical ? (setup.level ?? 'mid') : null,
    length: setup.length,
  }
}

export function progressFields(turn: Turn, index: number, catalog?: Question[]) {
  const q = turn.questionId ? questionById(turn.questionId, catalog) : undefined
  const review = q && !turn.skipped ? technicalFeedback(q, turn.answer ?? '') : undefined
  return {
    turn: index,
    questionId: turn.questionId ?? null,
    followUp: !!turn.followUp,
    skipped: !!turn.skipped,
    matched: review?.matched ?? null,
  }
}

type SearchInput = { role: string; level: string; skills: [number, number][] }
type SearchResponse = { mode: string; scores: Record<string, number> }
export async function rankedCatalog(
  setup: Setup,
  catalog: Question[],
  search: (body: SearchInput) => Promise<SearchResponse> = (body) => request('retrieval', body),
) {
  const role = resolveRole(setup)?.id
  if (!role) return catalog
  const skills = semanticSkills(setup.job, setup.resume)
  if (!skills.length) return catalog
  try {
    const { mode, scores } = await search({ role, level: setup.level ?? 'mid', skills })
    if (
      mode === 'semantic' &&
      catalog.every((q) => Number.isFinite(scores[q.id]) && Math.abs(scores[q.id]) <= 1.00001)
    )
      return catalog.map((q) => ({ ...q, semanticScore: scores[q.id] }))
  } catch {
    // Retrieval is optional. Saving anonymous progress remains available independently.
  }
  return catalog
}

export type SaveState = 'local' | 'connected' | 'saving' | 'saved' | 'offline'
export async function beginSession(setup: Setup, onStatus: (state: SaveState) => void) {
  const fields = sessionFields(setup)
  let catalog: Question[] | undefined
  if (fields.mode === 'technical') {
    catalog = await request<Question[]>(
      'questions?' + new URLSearchParams({ role: fields.role!, level: fields.level! }),
    )
    if (
      !Array.isArray(catalog) ||
      catalog.length < setup.length ||
      new Set(catalog.map((q) => q.id)).size !== catalog.length ||
      catalog.some(
        (q) =>
          !q.id ||
          q.role !== fields.role ||
          q.level !== fields.level ||
          !q.question_fa ||
          !q.hint_fa ||
          !q.source?.dataset ||
          !q.reference_answer_fa ||
          !Array.isArray(q.skills) ||
          q.expected_concepts?.length !== 2 ||
          q.follow_ups?.length !== 3,
      )
    ) {
      throw Error('Incomplete question set')
    }
    catalog = await rankedCatalog(setup, catalog)
  }
  const access = await request<Access>('interviews', fields)
  try {
    sessionStorage.setItem(storageKey, JSON.stringify({ id: access.id, token: access.token }))
  } catch {
    /* Tab storage can be disabled. */
  }
  const path = 'interviews/' + access.id
  let queued = 0
  let finished = false
  let pending = Promise.resolve()
  let failed = false
  function record(result: Result) {
    if (failed || finished) return
    const completed = result.turns.length - (result.done ? 0 : 1)
    if (completed === queued && !result.done) return
    const updates = result.turns
      .slice(queued, completed)
      .map((turn, i) => progressFields(turn, queued + i + 1, catalog))
    queued = completed
    finished = result.done
    const close = result.done
    onStatus('saving')
    const task = pending
      .then(async () => {
        if (failed) return
        for (const body of updates) await request(path + '/answers', body, access.token)
        if (close) await request(path + '/finish', {}, access.token)
        if (pending === task) onStatus(close ? 'saved' : 'connected')
      })
      .catch(() => {
        failed = true
        onStatus('offline')
      })
    pending = task
    return task
  }
  const enabled = setup.ai === true && access.generationEnabled === true
  const attempted = new Set<number>()
  async function generate(result: Result, signal: AbortSignal) {
    const turn = result.turns.length - 1
    const next = result.turns.at(-1)
    const opening = result.turns.at(-2)
    if (!enabled || result.done || !next?.followUp || !opening?.answer || opening.skipped ||
        opening.followUp || turn !== queued || attempted.has(turn) || attempted.size >= 4)
      return null
    const body = generationFields(next, turn)
    if (!body) return null
    attempted.add(turn)
    try {
      await pending
      if (signal.aborted || failed || finished || turn !== queued) return null
      const data = await request<unknown>(path + '/generate', body, access.token,
        AbortSignal.any([signal, AbortSignal.timeout(12000)]))
      if (signal.aborted || finished || turn !== queued) return null
      const q = next.questionId ? questionById(next.questionId, catalog) : undefined
      return validated(data, next, result.turns.slice(0, turn), q)
    } catch {
      return null
    }
  }
  return { catalog, record, enabled, generate }
}
