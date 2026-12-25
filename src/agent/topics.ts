// Canonical names also supply safe text for questions. Never quote arbitrary document instructions.
export const skills = [
  'Python',
  'SQL',
  'Java',
  'JavaScript',
  'TypeScript',
  'React',
  'Node.js',
  'C++',
  'C#',
  'Go',
  'Rust',
  'PHP',
  'Swift',
  'Kotlin',
  'Ruby',
  'HTML',
  'CSS',
  'Vue',
  'Angular',
  'Next.js',
  'Django',
  'Flask',
  'FastAPI',
  'Spring Boot',
  'GraphQL',
  'REST APIs',
  'Git',
  'Linux',
  'AWS',
  'Azure',
  'GCP',
  'Docker',
  'Kubernetes',
  'Terraform',
  'CI/CD',
  'PostgreSQL',
  'MySQL',
  'MongoDB',
  'Redis',
  'Spark',
  'dbt',
  'ETL',
  'Excel',
  'Power BI',
  'Tableau',
  'Looker',
  'Google Sheets',
  'data analysis',
  'data visualization',
  'machine learning',
  'deep learning',
  'statistics',
  'A/B testing',
  'system design',
  'testing',
  'security',
  'accessibility',
  'Figma',
  'Sketch',
  'Photoshop',
  'Illustrator',
  'user research',
  'usability testing',
  'prototyping',
  'wireframing',
  'design systems',
  'product design',
  'UX',
  'UI',
  'product management',
  'project management',
  'prioritization',
  'roadmapping',
  'Agile',
  'Scrum',
  'Jira',
  'stakeholder management',
  'leadership',
  'communication',
  'collaboration',
  'teamwork',
  'problem solving',
  'mentoring',
  'public speaking',
  'time management',
  'conflict resolution',
  'Salesforce',
  'CRM',
  'customer support',
  'customer service',
  'sales',
  'negotiation',
  'marketing',
  'SEO',
  'copywriting',
  'content strategy',
  'social media',
  'recruiting',
  'onboarding',
  'payroll',
  'training',
  'teaching',
  'budgeting',
  'accounting',
  'financial modeling',
  'reporting',
  'operations',
  'logistics',
  'inventory management',
  'quality control',
  'scheduling',
  'event planning',
  'writing',
  'research',
  'editing',
  'translation',
  'documentation',
  'AutoCAD',
  'SolidWorks',
  'patient care',
  'case management',
]
export function topics(job: string) {
  const lower = job.toLowerCase()
  return skills
    .filter((s) => lower.includes(s.toLowerCase()))
    .sort((a, b) => lower.indexOf(a.toLowerCase()) - lower.indexOf(b.toLowerCase()))
}

const aliases: Record<string, string[]> = {
  'Node.js': ['NodeJS', 'Node JS'],
  React: ['React.js', 'ReactJS'],
  Go: ['Golang'],
  'Next.js': ['NextJS'],
  JavaScript: ['JS'],
  TypeScript: ['TS'],
  PostgreSQL: ['Postgres'],
  Vue: ['Vue.js', 'VueJS'],
  AWS: ['Amazon Web Services'],
  GCP: ['Google Cloud'],
  'REST APIs': ['REST API', 'RESTful APIs'],
  'machine learning': ['ML'],
  Kubernetes: ['K8s'],
  Excel: ['Microsoft Excel'],
  'CI/CD': ['continuous integration'],
}
const patterns = skills.map((name) => {
  const variants = [...(aliases[name] ?? []), name].map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  return { name, regex: new RegExp('(?<![\\w])(?:' + variants.join('|') + ')(?![\\w])', 'ig') }
})
function mentions(text: string) {
  const matches = patterns
    .flatMap(({ name, regex }) =>
      Array.from(text.matchAll(regex), (m) => ({
        name,
        start: m.index,
        end: m.index + m[0].length,
      })),
    )
    .sort((a, b) => a.start - b.start || b.end - a.end)
  // Prefer complete phrases over contained terms, e.g. user research over research.
  let rightEdge = 0
  return matches.filter((m) => {
    const overlaps = m.start < rightEdge
    rightEdge = Math.max(rightEdge, m.end)
    return !overlaps
  })
}
function context(text: string, start: number, end: number) {
  const before = text
    .slice(Math.max(0, start - 70), start)
    .split(/[.!?;\n]|\bbut\b/i)
    .pop()!
    .slice(-65)
  const after = text
    .slice(end, end + 50)
    .split(/[.!?;\n]|\bbut\b/i)[0]
    .slice(0, 45)
  return { before, after }
}
export function requirements(text: string) {
  const ranked = mentions(text)
    .map(({ name, start, end }) => {
      const { before, after } = context(text, start, end)
      const optional = /optional|preferred|nice.to.have|a plus|bonus/i.test(before + ' ' + after)
      return { name, optional }
    })
    .sort((a, b) => Number(a.optional) - Number(b.optional))
  return [...new Set(ranked.map((m) => m.name))]
}
export function evidence(text: string, topic: string) {
  for (const { name, start, end } of mentions(text)) {
    if (name !== topic) continue
    const { before, after } = context(text, start, end)
    if (
      /\b(never|no|not|without|haven['’]t|don['’]t|lack(?:ing)?|cannot|can['’]t)\b[^,]{0,40}$/i.test(
        before,
      ) ||
      /^\s*[:–-]?\s*(?:none|no experience|not yet)\b/i.test(after)
    )
      return 'gap'
    if (/\b(learning|studying|beginner in|new to)\b[^,]{0,24}$/i.test(before)) return 'learning'
    return 'match'
  }
  return 'requirement'
}
