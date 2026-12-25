import { normalize } from '../lib/persian'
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
function mentions(text: string, matchers = patterns) {
  const matches = matchers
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

// Persian labels are also accepted as aliases for English skill names.
const labels: Record<string, string> = {
  'REST APIs': 'رابط‌های REST',
  'data analysis': 'تحلیل داده',
  'data visualization': 'مصورسازی داده',
  'machine learning': 'یادگیری ماشین',
  'deep learning': 'یادگیری عمیق',
  statistics: 'آمار',
  'A/B testing': 'آزمون A/B',
  'system design': 'طراحی سیستم',
  testing: 'آزمون نرم‌افزار',
  security: 'امنیت',
  accessibility: 'دسترس‌پذیری',
  'user research': 'پژوهش کاربر',
  'usability testing': 'آزمون کاربردپذیری',
  prototyping: 'نمونه‌سازی',
  wireframing: 'طراحی وایرفریم',
  'design systems': 'سیستم طراحی',
  'product design': 'طراحی محصول',
  'product management': 'مدیریت محصول',
  'project management': 'مدیریت پروژه',
  prioritization: 'اولویت‌بندی',
  roadmapping: 'تدوین نقشه راه',
  'stakeholder management': 'مدیریت ذی‌نفعان',
  leadership: 'رهبری',
  communication: 'ارتباط مؤثر',
  collaboration: 'همکاری',
  teamwork: 'کار تیمی',
  'problem solving': 'حل مسئله',
  mentoring: 'مربیگری',
  'public speaking': 'سخنرانی',
  'time management': 'مدیریت زمان',
  'conflict resolution': 'حل تعارض',
  'customer support': 'پشتیبانی مشتری',
  'customer service': 'خدمات مشتریان',
  sales: 'فروش',
  negotiation: 'مذاکره',
  marketing: 'بازاریابی',
  copywriting: 'تبلیغ‌نویسی',
  'content strategy': 'استراتژی محتوا',
  'social media': 'شبکه‌های اجتماعی',
  recruiting: 'جذب نیرو',
  onboarding: 'معارفهٔ کارکنان',
  payroll: 'حقوق و دستمزد',
  training: 'آموزش',
  teaching: 'تدریس',
  budgeting: 'بودجه‌بندی',
  accounting: 'حسابداری',
  'financial modeling': 'مدل‌سازی مالی',
  reporting: 'گزارش‌دهی',
  operations: 'عملیات',
  logistics: 'لجستیک',
  'inventory management': 'مدیریت موجودی',
  'quality control': 'کنترل کیفیت',
  scheduling: 'زمان‌بندی',
  'event planning': 'برنامه‌ریزی رویداد',
  writing: 'نویسندگی',
  research: 'پژوهش',
  editing: 'ویرایش',
  translation: 'ترجمه',
  documentation: 'مستندسازی',
  'patient care': 'مراقبت از بیمار',
  'case management': 'مدیریت پرونده',
}
const spellings: Record<string, string[]> = {
  Python: ['پایتون'],
  SQL: ['اس کیو ال', 'اس‌کیوال'],
  Java: ['جاوا'],
  JavaScript: ['جاوااسکریپت', 'جاوا اسکریپت'],
  TypeScript: ['تایپ اسکریپت'],
  React: ['ری‌اکت', 'ریکت', 'ری اکت'],
  'Node.js': ['نود جی اس', 'نودجی‌اس'],
  Docker: ['داکر'],
  Kubernetes: ['کوبرنتیز'],
  Git: ['گیت'],
  Linux: ['لینوکس'],
  Figma: ['فیگما'],
  Excel: ['اکسل'],
  Photoshop: ['فتوشاپ'],
  AWS: ['آمازون وب سرویس'],
  Django: ['جنگو'],
  Go: ['گولنگ'],
  SEO: ['سئو'],
  Agile: ['چابک'],
  Scrum: ['اسکرام'],
  Jira: ['جیرا'],
  UI: ['رابط کاربری'],
  UX: ['تجربه کاربری'],
  'Power BI': ['پاور بی آی'],
  'customer support': ['پشتیبانی مشتریان'],
  'customer service': ['خدمات مشتری'],
  'user research': ['تحقیق کاربر', 'تحقیقات کاربری', 'تحقیق کاربری'],
  'data analysis': ['تحلیل داده‌ها'],
  'machine learning': ['یادگیری ماشینی'],
  'usability testing': ['تست کاربردپذیری'],
  'design systems': ['سیستم‌های طراحی'],
  'problem solving': ['حل مساله'],
  communication: ['مهارت ارتباطی'],
  recruiting: ['استخدام نیرو'],
}
const faPatterns = skills.map((name) => {
  const variants = [name, ...(aliases[name] ?? []), ...(spellings[name] ?? []), labels[name]]
    .filter(Boolean)
    .map(normalize)
  const source = variants
    .sort((a, b) => b.length - a.length)
    .map((v) => v.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    .join('|')
  return {
    name: labels[name] ?? name,
    regex: new RegExp('(?<![\\p{L}\\p{N}_])(?:' + source + ')(?![\\p{L}\\p{N}_])', 'gu'),
  }
})
function clause(text: string, start: number, end: number) {
  const split = /[.!?؟؛،,;\n]| اما | ولی |\bbut\b/u
  const before = text
    .slice(Math.max(start - 65, 0), start)
    .split(split)
    .at(-1)!
  const after = text.slice(end, end + 65).split(split)[0]
  return before + ' ' + after
}
export function requirementsFa(raw: string) {
  const text = normalize(raw)
  const ranked = mentions(text, faPatterns)
    .map(({ name, start, end }) => ({
      name,
      optional: /اختیاری|مزیت|ترجیح|امتیاز|optional|preferred|nice.to.have|bonus|a plus/.test(
        clause(text, start, end),
      ),
    }))
    .sort((a, b) => Number(a.optional) - Number(b.optional))
  return [...new Set(ranked.map((row) => row.name))]
}
export function evidenceFa(raw: string, topic: string) {
  const text = normalize(raw)
  for (const { name, start, end } of mentions(text, faPatterns)) {
    if (topic !== name) continue
    const context = clause(text, start, end)
    if (
      /ندارم|نداشته|نکرد|نیستم|بلد نیست|هیچ تجربه|بی تجربه|آشنا نیست|بدون سابقه|بدون تجربه|نمی دانم|نمی توانم|\b(?:never|without|no|not|cannot|haven['’]t)\b/.test(
        context,
      )
    )
      return 'gap'
    if (
      /در حال یادگیری|مشغول یادگیری|یاد می گیرم|تازه کار|مبتدی|\b(?:learning|studying|beginner)\b/.test(
        context,
      )
    )
      return 'learning'
    return 'match'
  }
  return 'requirement'
}

// Match whole phrases in either script, keeping punctuation inside names such as C# and Node.js.
export function phraseMatcher(input: string) {
  const text = normalize(input)
  return (phrase: string) => {
    const key = normalize(phrase).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    return !!key && new RegExp('(?:^|[^\\p{L}\\p{N}])' + key + '(?=$|[^\\p{L}\\p{N}])', 'u').test(text)
  }
}
