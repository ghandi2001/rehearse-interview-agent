import roles from '../data/roles.json'
import { phraseMatcher } from './topics'
import { normalize } from '../lib/persian'

export { roles }
export type Role = (typeof roles)[number]

// Avoid resolving ties by the order of the role catalogue.
export function detectRole(text: string, available = roles) {
  if (!text.trim()) return
  const heading = phraseMatcher(text.split('\n')[0])
  const matches = phraseMatcher(text)
  const ranked = available
    .map((role) => {
      const names = [role.fa, role.en, ...role.aliases]
      const title = Math.max(
        0,
        ...names.map((name) =>
          matches(name) ? (heading(name) ? 200 : 100) + normalize(name).length : 0,
        ),
      )
      const skills = role.skills.filter((s) => matches(s)).length * 2 + Number(matches(role.skills[0]))
      return { role, score: title || skills }
    })
    .sort((a, b) => b.score - a.score)
  if (ranked[0]?.score > (ranked[1]?.score ?? 0)) return ranked[0].role
}

export function resolveRole({
  role,
  job,
  resume,
  availableRoles,
}: {
  role?: string
  job: string
  resume: string
  availableRoles?: Role[]
}) {
  const available = availableRoles?.length ? availableRoles : roles
  return role
    ? available.find((r) => r.id === role)
    : (detectRole(job, available) ?? detectRole(resume, available))
}
