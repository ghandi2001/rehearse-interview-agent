// Keep the coordinate order stable. Bump the collection version when it changes.
const intents = [
  'general',
  'match',
  'requirement',
  'learning',
  'gap',
  'action',
  'obstacle',
  'team',
  'impact',
  'vague',
]
const cues = [
  /python|java|typescript|react|docker|node\.js|git|aws|api|kubernetes|linux|پایتون|برنامه نویسی|داکر|گیت/i,
  /data|sql|excel|power bi|tableau|analytics|statistics|reporting|داده|اکسل|گزارش|آمار/i,
  /figma|design|research|prototyp|usability|ux|wirefram|طراحی|فیگما|پژوهش|کاربردپذیری|نمونه‌سازی/i,
  /customer|sales|marketing|support|negotiat|crm|مشتری|فروش|بازاریابی|مذاکره/i,
  /leadership|manag|collaborat|team|mentor|communication|رهبری|مدیریت|همکاری|تیمی|مربیگری|ارتباط/i,
  /measurement|baseline|\d+%|measure|metric|اندازه|مقایسه|درصد|٪|سنجش/i,
  /transfer|related|draw on|مرتبط|انتقال|به یادگیری/i,
  /decision|guided|priorit|deadline|تصمیم|اولویت|موعد/i,
  /disagree|conflict|challenge|اختلاف|تعارض|مشکل/i,
]

export function coachVector({
  kind,
  topic,
  question,
}: {
  kind: string
  topic: string
  question: string
}) {
  const text = topic + ' ' + question
  return [
    ...intents.map((intent) => (intent === kind ? 2 : 0)),
    ...cues.map((re) => Number(re.test(text))),
  ]
}
