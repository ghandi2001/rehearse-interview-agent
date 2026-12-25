import { coachVector } from '../src/coachVector.ts'

// Hand-authored practice material only. IDs are stable across app restarts.
const library = [
  [
    1,
    'general',
    '',
    'از یکی از مسئولیت‌های قبلی‌تان بگویید که با این شغل ارتباط دارد. توضیح دهید چه تصمیمی گرفتید و نتیجه چه شد.',
  ],
  [
    2,
    'match',
    '',
    'یک پروژه را انتخاب کنید. مسئله را شرح دهید و روی کاری که شخصاً انجام دادید تمرکز کنید.',
  ],
  [
    3,
    'match',
    'Python',
    'ورودی برنامه، یکی از تصمیم‌های فنی و روشی را که برای بررسی درستی خروجی به کار بردید، توضیح دهید.',
  ],
  [
    4,
    'match',
    'SQL',
    'از پرسش اصلی و داده‌هایی که داشتید شروع کنید. بگویید پیش از ارائهٔ نتیجه، درستی اعداد را چطور بررسی کردید.',
  ],
  [
    5,
    'match',
    'Figma',
    'از نیاز کاربر شروع کنید. یکی از تصمیم‌های طراحی و بازخوردی را که باعث تغییر آن شد شرح دهید.',
  ],
  [
    6,
    'match',
    'customer',
    'بگویید مشتری چه می‌خواست، چطور نیازش را شناختید و اقدام شما چه نتیجه‌ای داشت.',
  ],
  [
    7,
    'match',
    'leadership',
    'تصمیمی را که بر عهدهٔ شما بود مشخص کنید و بگویید چطور با دیگران به توافق رسیدید.',
  ],
  [
    8,
    'requirement',
    '',
    'سطح تجربه‌تان را دقیق بگویید. از یک دورهٔ آموزشی، پروژهٔ شخصی یا مهارت مرتبط مثال بزنید.',
  ],
  [
    9,
    'learning',
    '',
    'از تمرینی که انجام داده‌اید بگویید. یک مشکل و روشی را که برای بررسی پیشرفتتان داشتید شرح دهید.',
  ],
  [10, 'gap', '', 'یک کار کوچک، یک منبع یادگیری و روشی برای سنجش پیشرفتتان انتخاب کنید.'],
  [
    11,
    'gap',
    'transfer',
    'از ابزار قبلی چه آموختید که اینجا هم کاربرد دارد؟ بگویید چه چیزی را باید از ابتدا یاد بگیرید.',
  ],
  [
    12,
    'action',
    '',
    'بگویید برای کسانی که از کارتان استفاده کردند چه تغییری رخ داد. اگر عددی ندارید از یک تغییر قابل مشاهده مثال بزنید.',
  ],
  [13, 'obstacle', '', 'محدودیت، گزینه‌های پیش رو و کاری را که برای حل مشکل انجام دادید توضیح دهید.'],
  [
    14,
    'team',
    '',
    'برای هدف مشترک از «ما» و برای تصمیم شخصی از «من» استفاده کنید. مسئولیت یکی از همکاران را هم توضیح دهید.',
  ],
  [15, 'impact', '', 'بگویید نتیجه را چطور سنجیدید و چه عوامل دیگری می‌توانستند روی آن اثر بگذارند.'],
  [
    16,
    'impact',
    'baseline',
    'یک شاخص را در دو بازهٔ مشابه مقایسه کنید. مقدار اولیه و روش جمع‌آوری آن را بگویید.',
  ],
  [17, 'vague', '', 'یک موقعیت مشخص را به یاد بیاورید. کجا بودید، چه کردید و چه تغییری رخ داد؟'],
  [
    18,
    'general',
    'deadline',
    'توضیح دهید چطور اولویت‌ها را تعیین کردید، از چه چیزی گذشتید و چه کسانی را در جریان گذاشتید.',
  ],
  [
    19,
    'general',
    'disagreement',
    'هر دو دیدگاه را منصفانه شرح دهید و بگویید چطور یک فرض را آزمودید یا به توافق رسیدید.',
  ],
]

const collection = '/collections/rehearse_hints_fa_v1'
export const points = library.map(([id, kind, topic, hint]) => ({
  id,
  vector: coachVector({ kind, topic, question: '' }),
  payload: { hint },
}))
const size = points[0].vector.length
export function validVector(v) {
  return (
    Array.isArray(v) &&
    v.length === size &&
    v.every((n) => n === 0 || n === 1 || n === 2) &&
    v.some(Boolean)
  )
}

async function request(path, method = 'GET', body) {
  const response = await fetch(process.env.QDRANT_URL + collection + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(3000),
  })
  if (!response.ok) throw Error('Qdrant returned ' + response.status)
  return (await response.json()).result
}

export async function seed() {
  if (!(await request('/exists')).exists) {
    await request('', 'PUT', { vectors: { size, distance: 'Cosine' } })
  }
  await request('/points?wait=true', 'PUT', { points })
}

export async function retrieve(query) {
  const result = await request('/points/query', 'POST', { query, limit: 1, with_payload: true })
  return result.points[0].payload.hint
}
