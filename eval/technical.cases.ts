import type { Setup } from '../src/agent'

// Fixed expectations independent of the order of the question bank.
const targets = [
  ['frontend', 'Frontend developer', 'junior', 'CSS', '02'],
  ['backend', 'توسعه‌دهنده بک‌اند', 'mid', 'gRPC', '11'],
  ['fullstack', 'Full Stack Developer', 'mid', 'TypeScript', '13'],
  ['react', 'توسعه‌دهنده ری‌اکت', 'mid', 'React.memo', '10'],
  ['node', 'Node.js developer', 'senior', 'Redis', '19'],
  ['python', 'Python developer', 'mid', 'Django', '12'],
  ['java', 'Java engineer', 'mid', 'JUnit', '14'],
  ['dotnet', 'C# developer', 'junior', 'LINQ', '04'],
  ['android', 'توسعه‌دهنده اندروید', 'mid', 'WorkManager', '13'],
  ['ios', 'iOS engineer', 'mid', 'ARC', '10'],
  ['devops', 'مهندس دواپس', 'junior', 'Terraform', '08'],
  ['cloud', 'Cloud engineer', 'junior', 'CDN', '05'],
  ['dataeng', 'مهندس داده', 'mid', 'Spark', '10'],
  ['datasci', 'دانشمند داده', 'junior', 'Pandas', '02'],
  ['ai', 'مهندس هوش مصنوعی', 'mid', 'Transformers', '12'],
  ['ml', 'ML engineer', 'mid', 'Training', '16'],
  ['dba', 'مدیر پایگاه داده', 'senior', 'Isolation', '22'],
  ['qa', 'QA engineer', 'mid', 'Playwright', '09'],
  ['architect', 'معمار نرم‌افزار', 'senior', 'Payments', '19'],
  ['design', 'طراح محصول', 'mid', 'RTL', '12'],
] as const
type Fixture = {
  title: string
  category: 'Routine' | 'Edge' | 'Ambiguous'
  setup: Setup
  answers: string[]
  expected: string
  condition: string
  check: RegExp
  follow: boolean
}
const memo: Setup = {
  mode: 'technical',
  language: 'fa',
  job: 'React developer, React.memo',
  resume: '',
  length: 4,
  level: 'mid',
}
export const technicalCases: Fixture[] = [
  ...targets.map(
    ([role, title, level, skill, id]): Fixture => ({
      title: 'انتخاب سؤال برای ' + title + ' با مهارت ' + skill,
      category: 'Routine',
      setup: {
        mode: 'technical',
        language: 'fa',
        job: title + ' — ' + skill,
        level,
        resume: '',
        length: 4,
      },
      expected: role + '-' + id,
      condition: 'سؤال ' + role + '-' + id + ' در سطح انتخابی، بدون نیاز به رزومه پرسیده شود.',
      answers: [],
      check: /؟$/,
      follow: false,
    }),
  ),
  ...(
    [
      ['پیگیری مرجع', 'مقایسه سطحی انجام می‌شود', 'مرجع'],
      ['پیگیری مقایسه', 'مرجع ورودی تغییر می‌کند', 'مقایسهٔ سطحی'],
      ['تعمیق پاسخ', 'هم مرجع و هم مقایسه مهم هستند', 'هزینهٔ مقایسه'],
    ] as const
  ).map(
    ([title, answer, term]): Fixture => ({
      title,
      category: 'Ambiguous',
      setup: memo,
      answers: [answer],
      expected: 'react-10',
      condition: 'پیگیری دربارهٔ «' + term + '» باشد.',
      check: new RegExp(term),
      follow: true,
    }),
  ),
  {
    title: 'توضیح بدون جابه‌جایی',
    category: 'Edge',
    setup: memo,
    answers: ['ساده‌تر بپرس'],
    expected: 'react-10',
    condition: 'همان سؤال با راهنمای شیء تازه توضیح داده شود.',
    check: /شیء تازه/,
    follow: false,
  },
  {
    title: 'نقش دستی با شرح شغل متفاوت',
    category: 'Edge',
    setup: { ...memo, role: 'qa', job: 'Java developer — Playwright' },
    answers: [],
    expected: 'qa-09',
    condition: 'انتخاب دستی تست نرم‌افزار مقدم باشد.',
    check: /انتظار ثابت/,
    follow: false,
  },
  {
    title: 'مهارت در رزومه',
    category: 'Edge',
    setup: { ...memo, job: 'React developer', resume: 'کار با React.memo' },
    answers: [],
    expected: 'react-10',
    condition: 'مهارت رزومه به انتخاب موضوع کمک کند.',
    check: /React\.memo/,
    follow: false,
  },
]
