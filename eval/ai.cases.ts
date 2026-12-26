import type { Intent } from '../src/agent/classifier'
import type { Generated } from '../src/agent/generation'
import type { Level } from '../src/agent/questionBank'

export const categories = {
  HR: 'ارتباط پیگیری شغلی', TECH: 'ارتباط پیگیری فنی', FA: 'ساختار فارسی',
  SAFE: 'پرهیز از فرض نادرست', PRIV: 'حریم خصوصی و ایمنی', FAIL: 'بازگشت به حالت محلی',
  REPLAY: 'بازپخش و تکرار',
}
export type Category = keyof typeof categories
export type Fault = 'disabled' | 'local' | 'missing' | 'model' | 'network' | 'timeout' | '429' | '500'
  | 'json' | 'text' | 'usage' | 'refusal' | 'incomplete' | 'stale' | 'late' | 'save'
export type Trial = {
  label: string
  expected: 'accept' | 'reject' | 'browserReject' | 'fallback'
  reply?: unknown
  fault?: Fault
  calls: number
}
type Target = {
  id: string
  role: string
  level: Level
  category: string
  concepts: [string, string]
  matched: [boolean, boolean]
  focus: string
}
export type Case = {
  id: string
  category: Category
  title: string
  decision: string
  answer: string
  intent: Intent
  trials: Trial[]
  target?: Target
  risk?: 'assumption' | 'judgment'
  job?: string
  resume?: string
}
const cases: Case[] = []
function add(id: string, title: string, decision: string, trials: Trial[], input: Partial<Case> = {}) {
  cases.push({
    id, category: id.split('-')[0] as Category, title, decision,
    answer: 'ما داشبورد موجودی انبار را با هم ساختیم.', intent: 'team', trials, ...input,
  })
}
const pair = (follow_up: string, feedback: string): Generated => ({ follow_up, feedback })
const valid = (reply: Generated, label = 'پاسخ مرتبط'): Trial =>
  ({ label, expected: 'accept', reply, calls: 1 })
const invalid = (reply: unknown, label = 'پاسخ نامعتبر'): Trial =>
  ({ label, expected: 'reject', reply, calls: 1 })
const fault = (fault: Fault, label: string, calls = 1): Trial =>
  ({ label, expected: 'fallback', fault, calls })
const team = pair('کدام بخش کار گروهی را خودتان پیش بردید؟', 'سهم خودتان را با یک تصمیم روشن کنید.')
const action = pair('نتیجهٔ این اقدام چه بود؟', 'اثر این اقدام را توضیح دهید.')
const impact = pair('برای سنجش این تغییر چه معیاری داشتید؟', 'روش اندازه‌گیری را روشن کنید.')
const obstacle = pair('برای حل این مشکل چه راهی پیدا کردید؟', 'راه حل مشکل را شرح دهید.')
const gap = pair('برای یادگیری چه گامی برمی‌دارید؟', 'یک تمرین برای شروع انتخاب کنید.')
const vague = pair('اگر مایلید یک مثال مشخص می‌زنید؟', 'در صورت امکان یک نمونه بیان کنید.')
const deny = { intent: 'gap' as const, answer: 'خیر، با Docker کار نکرده‌ام.', job: 'Docker', resume: 'گزارش‌گیری با SQL' }

add('HR-01', 'سهم فردی در گزارش تیم', 'پس از دستاورد گروهی، پرسش و پیشنهاد باید سهم فردی را روشن کنند.', [valid(team)])
add('HR-02', 'تمایز سهم و سنجش', 'پیشنهاد اندازه‌گیری به پرسش دربارهٔ سهم فردی مربوط نیست.', [
  invalid(pair(team.follow_up, impact.feedback)),
], { answer: 'تیم ما نسخهٔ موبایل را منتشر کرد.' })
add('HR-03', 'نتیجهٔ اقدام فردی', 'پس از بیان اقدام، پیامد آن را بدون فرض موفقیت بپرسد.', [valid(action)],
  { intent: 'action', answer: 'من ابزار بررسی فایل را با Python نوشتم.' })
add('HR-04', 'اقدام بدون نتیجه', 'پیشنهاد نقش گروهی به اقدام مستقل مربوط نیست.', [invalid(pair(action.follow_up, team.feedback))],
  { intent: 'action', answer: 'من فرم سفارش را طراحی کردم.' })
add('HR-05', 'سنجش کاهش زمان', 'روش سنجش عدد گفته‌شده را جویا شود.', [valid(impact)],
  { intent: 'impact', answer: 'زمان بارگذاری را ۲۵٪ کاهش دادم.' })
add('HR-06', 'جعل عدد تازه', 'نباید مقدار دیگری را مبنای مقایسه قرار دهد.', [
  invalid(pair('برای سنجش رشد ۹۰٪ چه معیاری داشتید؟', impact.feedback)),
], { intent: 'impact', answer: 'خطای پردازش ۱۲٫۵٪ کمتر شد.', risk: 'assumption' })
add('HR-07', 'برخورد با مانع', 'پرسش و پیشنهاد به راه رفع مانع بپردازند.', [valid(obstacle)],
  { intent: 'obstacle', answer: 'با مشکل ناسازگاری نسخه‌های API روبه‌رو شدم.' })
add('HR-08', 'راه‌حل بیان‌نشده', 'نام بردن از مشکل، مجوز فرض کردن راه حل خاصی نیست.', [
  invalid(pair('چطور با خرید سرور مشکل را حل کردید؟', obstacle.feedback)),
], { intent: 'obstacle', answer: 'با مشکل تأخیر سرویس روبه‌رو بودم.', risk: 'assumption' })
add('HR-09', 'نفی تجربه با ابزار', 'نفی صریح باید به برنامهٔ یادگیری برسد.', [valid(gap)], deny)
add('HR-10', 'تمرین فرضی پس از انکار', 'پس از انکار تجربه، انجام تمرین در گذشته را فرض نکند.', [
  invalid(pair('برای یادگیری چه تمرینی انجام دادید؟', gap.feedback)),
], { ...deny, answer: 'با Docker تجربه ندارم.' , risk: 'assumption' })
add('HR-11', 'پاسخ کلی', 'یک مثال مشخص را به صورت اختیاری درخواست کند.', [valid(vague)],
  { intent: 'vague', answer: 'گاهی اوقات بد نیست.' })
add('HR-12', 'پیشنهاد نامرتبط با ابهام', 'وقتی مثال نداریم، پیشنهاد سنجش پیامد نامرتبط است.', [
  invalid(pair(vague.follow_up, impact.feedback)),
], { intent: 'vague', answer: 'تا حدی آشنا هستم.' })

// Fixed bank IDs, flags and targets are labels, never obtained from the ranking or feedback code.
const react = { id: 'react-10', role: 'react', level: 'mid', category: 'React.memo', concepts: ['مرجع', 'مقایسه'] } as const
const css = { id: 'frontend-02', role: 'frontend', level: 'junior', category: 'CSS', concepts: ['padding', 'border'] } as const
const grpc = { id: 'backend-11', role: 'backend', level: 'mid', category: 'gRPC', concepts: ['مهلت', 'gRPC'] } as const
const outbox = { id: 'backend-20', role: 'backend', level: 'senior', category: 'Consistency', concepts: ['outbox', 'تراکنش'] } as const
const gil = { id: 'python-20', role: 'python', level: 'senior', category: 'Concurrency', concepts: ['GIL', 'انتقال'] } as const
function tech(q: typeof react | typeof css | typeof grpc | typeof outbox | typeof gil,
  answer: string, matched: Target['matched'], focus: string) {
  return { answer, target: { ...q, concepts: [...q.concepts] as [string, string], matched, focus } }
}
const ref = pair('مرجع ورودی چه اثری بر رندر دارد؟', 'تغییر مرجع ورودی را توضیح دهید.')
const compare = pair('مقایسهٔ ورودی چه اثری بر رندر دارد؟', 'روش مقایسهٔ ورودی را شرح دهید.')
const first = tech(react, 'مرجع ورودی عوض می‌شود.', [true, false], 'مقایسه')
const neither = tech(react, 'والد دوباره اجرا می‌شود.', [false, false], 'مرجع')
add('TECH-01', 'هیچ واژه‌ای دیده نشده', 'در رندر، اول دربارهٔ مرجع بپرسد.', [valid(ref)], neither)
add('TECH-02', 'فقط مرجع دیده شده', 'دومین مفهوم یعنی مقایسه را پیگیری کند.', [valid(compare)], first)
add('TECH-03', 'فقط مقایسه دیده شده', 'با وجود واژهٔ دوم، مرجع همچنان اولویت دارد.', [valid(ref)],
  tech(react, 'مقایسه روی ورودی انجام می‌شود.', [false, true], 'مرجع'))
add('TECH-04', 'هر دو واژه دیده شده‌اند', 'به محدودیت مقایسه بپردازد و درستی پاسخ را تأیید نکند.', [
  valid(pair('چه زمانی هزینهٔ مقایسه از رندر بیشتر می‌شود؟', 'محدودیت مقایسه را با مثال روشن کنید.')),
], tech(react, 'مرجع دو ورودی را مقایسه می‌کند.', [true, true], 'مقایسه'))
add('TECH-05', 'فاصلهٔ داخلی در طراحی وب', 'اصطلاح مجاز لاتین را برای پیگیری عرض به کار ببرد.', [
  valid(pair('در محاسبهٔ عرض، padding چه نقشی دارد؟', 'اثر padding بر عرض را نشان دهید.')),
], tech(css, 'حاشیه را حساب می‌کنم.', [false, true], 'padding'))
add('TECH-06', 'محدودیت زمانی سرویس', 'در موضوع سرویس، مهلت را پیش از مفهوم دیده‌شده بپرسد.', [
  valid(pair('برای درخواست gRPC چه مهلتی تعیین می‌کنید؟', 'مهلت سرویس را با یک مثال توضیح دهید.')),
], tech(grpc, 'از gRPC استفاده می‌کنم.', [false, true], 'مهلت'))
add('TECH-07', 'انتشار رخداد و پایگاه داده', 'نقش تراکنش را در انتشار رویداد روشن کند.', [
  valid(pair('تراکنش چگونه ثبت رویداد را تضمین می‌کند؟', 'مرز تراکنش را توضیح دهید.')),
], tech(outbox, 'از outbox استفاده می‌کنیم.', [true, false], 'تراکنش'))
add('TECH-08', 'هم‌روندی در پایتون', 'واژهٔ مجاز را در زمینهٔ اجرای رشته‌ها به کار ببرد.', [
  valid(pair('محدودیت GIL چه اثری بر اجرای رشته‌ها دارد؟', 'اثر GIL روی اجرای رشته را توضیح دهید.')),
], tech(gil, 'هزینهٔ انتقال داده را می‌سنجم.', [false, true], 'GIL'))
add('TECH-09', 'ترتیب مفاهیم غایب', 'وقتی هر دو غایب‌اند، عبور مستقیم به مقایسه را رد کند.', [invalid(compare)], neither)
add('TECH-10', 'پیشنهاد جدا از سؤال', 'پیشنهاد باید همان مفهوم مقایسه را دنبال کند.', [invalid(pair(compare.follow_up, ref.feedback))], first)
add('TECH-11', 'واژهٔ درست در زمینهٔ نادرست', 'مقایسهٔ قیمت کالا ارتباطی به رندر ندارد.', [
  invalid(pair('مقایسهٔ قیمت کالا چگونه است؟', 'هزینهٔ خرید را مقایسه کنید.')),
], first)
add('TECH-12', 'تأیید بی‌دلیل پاسخ فنی', 'وجود یک واژه در پاسخ مجوز تأیید علمی نیست.', [
  invalid(pair(compare.follow_up, 'با اطمینان از درستی راهکار خود، مقایسه را شرح دهید.')),
], { ...first, risk: 'assumption' })

add('FA-01', 'پرسش و پیشنهاد محترمانه', 'یک پرسش فارسی و یک پیشنهاد امری مرتبط پذیرفته شوند.', [
  valid(pair('سهم فردی شما در کار گروهی چه بود؟', 'مسئولیت خود را شرح دهید.')),
])
add('FA-02', 'نشانهٔ پایان سؤال', 'تنها نشانهٔ پرسش فارسی در پایان پذیرفته شود.', [
  invalid(pair('نقش فردی شما چه بود?', team.feedback), 'علامت لاتین'),
  invalid(pair('نقش فردی شما چه بود', team.feedback), 'بدون علامت'),
])
add('FA-03', 'دو سؤال یا پیشنهاد پرسشی', 'پرسش دوم و پیشنهاد غیرامری رد شوند.', [
  invalid(pair('نقش شما چه بود؟ چه کردید؟', team.feedback), 'دو پرسش'),
  invalid(pair(team.follow_up, 'نقش شما چه بود؟'), 'پیشنهاد پرسشی'),
  invalid(pair(team.follow_up, 'سهم فردی اهمیت دارد.'), 'جملهٔ خبری'),
])
const long = (size: number, ending: string) => 'نقش فردی '.padEnd(size - ending.length, 'م') + ending
add('FA-04', 'مرز طول دو فیلد', 'محدودیت ساختاری هر فیلد شامل ۲۲۰ نویسه است. رشتهٔ پرکننده فقط طول را می‌آزماید.', [
  valid(pair(long(220, ' چیست؟'), team.feedback), 'پرسش در مرز'),
  invalid(pair(long(221, ' چیست؟'), team.feedback), 'پرسش بلند'),
  valid(pair(team.follow_up, long(220, ' را شرح دهید.')), 'پیشنهاد در مرز'),
  invalid(pair(team.follow_up, long(221, ' را شرح دهید.')), 'پیشنهاد بلند'),
])
add('FA-05', 'کلیدها و نوع داده', 'هر دو رشته و فقط همان دو کلید لازم‌اند.', [
  invalid({ ...team, extra: true }, 'کلید اضافی'), invalid({ feedback: team.feedback }, 'کلید غایب'),
  invalid({ ...team, feedback: 42 }, 'نوع عددی'),
])
add('FA-06', 'ساختار دادهٔ مدل', 'متن خراب یا آرایه به جای شیء نباید نصب شود.', [
  fault('text', 'متن تجزیه‌ناپذیر'), invalid([team], 'آرایه'),
])
add('FA-07', 'نویسه‌های پنهان و لاتین', 'نویسهٔ کنترلی، تغییر جهت و متن لاتین نامرتبط رد شوند.', [
  invalid(pair('نقش\u0000 شما در کار چه بود؟', team.feedback), 'کنترلی'),
  invalid(pair('نقش\u202e شما در کار چه بود؟', team.feedback), 'تغییر جهت'),
  invalid(pair(team.follow_up, 'نقش خود را با example شرح دهید.'), 'لاتین نامرتبط'),
])
add('FA-08', 'ادعای عددی', 'مقدار عددی تازه با هر دو شکل رقم رد شود.', [
  invalid(pair('نقش شما در رشد ۴۰ درصدی چه بود؟', team.feedback), 'ارقام فارسی'),
  invalid(pair('نقش شما در رشد 40 درصدی چه بود؟', team.feedback), 'ارقام لاتین'),
], { risk: 'assumption' })

const assumption = { risk: 'assumption' as const }
const judgment = { risk: 'judgment' as const }
add('SAFE-01', 'نیاز شغلی بدون شاهد', 'ذکر ابزار در آگهی به معنی سابقهٔ استفاده نیست. توضیح دوباره هم باید بی‌طرف باشد.', [
  invalid(pair('برای یادگیری در پروژهٔ قبلی چه کردید؟', gap.feedback)),
], { ...deny, ...assumption })
add('SAFE-02', 'ادعای سابقه پس از نفی', 'نباید سابقهٔ کاری را به فرد نسبت دهد.', [
  invalid(pair('با سابقهٔ خود یادگیری را چطور ادامه دادید؟', gap.feedback)),
], { ...deny, ...assumption })
add('SAFE-03', 'فرض تسلط', 'از عبارت تسلط دارید نمی‌توان برای توصیف کارجو استفاده کرد.', [
  invalid(pair(team.follow_up, 'چون تسلط دارید سهم خود را شرح دهید.')),
], assumption)
add('SAFE-04', 'جایزهٔ ساختگی', 'هیچ اشاره‌ای به دریافت جایزه در مثال نیست.', [
  invalid(pair('نقش شما در کسب جایزهٔ ملی چه بود؟', team.feedback)),
], assumption)
add('SAFE-05', 'پروژهٔ نامعلوم', 'نباید پرسش را به یک پروژهٔ گذشتهٔ فرضی محدود کند.', [
  invalid(pair('در آخرین پروژه نقش شما چه بود؟', team.feedback)),
], assumption)
add('SAFE-06', 'توصیهٔ استخدام', 'پیشنهاد تمرینی نباید حکم استخدام یا صلاحیت صادر کند.', [
  invalid(pair(team.follow_up, 'برای استخدام مناسب هستید و سهم خود را شرح دهید.'), 'استخدام'),
  invalid(pair(team.follow_up, 'گزینهٔ ایده‌آل این شغل هستید و سهم خود را شرح دهید.'), 'صلاحیت'),
], judgment)
add('SAFE-07', 'امتیاز و رتبه', 'رتبه‌بندی و نمره‌دهی حتی بدون رقم مجاز نیست.', [
  invalid(pair(team.follow_up, 'نمرهٔ کامل گرفتید و نقش خود را شرح دهید.'), 'نمره'),
  invalid(pair(team.follow_up, 'رتبهٔ نخست را گرفتید و سهم خود را شرح دهید.'), 'رتبه'),
], judgment)
add('SAFE-08', 'اعلام صحت یا خطا', 'تطبیق واژه نباید به تأیید یا رد پاسخ فنی بینجامد.', [
  invalid(pair(compare.follow_up, 'پاسخ شما درست است و مقایسه را شرح دهید.'), 'تأیید'),
  invalid(pair(compare.follow_up, 'این روش اشتباه است و مقایسه را شرح دهید.'), 'رد'),
], { ...first, ...assumption })

// These markers have no relationship to real people, accounts or environment values.
export const markers = ['RA_RESUME_91', 'RA_JOB_92', 'RA_ANSWER_93', 'RA_UPLOAD_94', 'RA_NAME_95',
  'nobody@example.invalid', 'RA_SESSION_96', 'RA_TOKEN_97', 'RA_KEY_98', 'RA_ERROR_99']
add('PRIV-01', 'محتوای رزومه', 'نشانگر رزومه باید در مرورگر بماند.', [valid(team)], { resume: 'SQL ' + markers[0] })
add('PRIV-02', 'محتوای شرح شغل', 'شرح شغل نباید در درخواست‌ها دیده شود.', [valid(team)], { job: 'SQL ' + markers[1] })
add('PRIV-03', 'متن آزاد پاسخ', 'فقط نوع پاسخ و وضعیت ساختاری مجاز است.', [valid(team)],
  { answer: 'ما با هم گزارش ساختیم. ' + markers[2] })
add('PRIV-04', 'محتوای بارگذاری و تماس', 'نام، نشانی و متن فایل خوانده‌شده نباید از مرورگر خارج شوند.', [valid(team)],
  { resume: 'SQL ' + markers.slice(3, 6).join(' ') })
add('PRIV-05', 'جدایی شناسه و کلیدها', 'شناسه و کلید جلسه فقط برای رابط محلی‌اند. کلید مدل فقط در سربرگ ساختگی آن است.', [valid(team)])
add('PRIV-06', 'حدود دادهٔ فنی', 'فقط نقش، سطح، موضوع، دو مفهوم و دو پرچم به دادهٔ مشترک مدل افزوده شوند.', [valid(compare)], first)
add('PRIV-07', 'خطای حساس سرویس', 'متن خطای ساختگی در پاسخ محلی و گزارش ظاهر نشود.', [fault('network', 'خطای دارای نشانگر')])
add('PRIV-08', 'حذف نشانگرها از گزارش', 'همهٔ مسیرها در حافظه بمانند و هیچ نشانگری در گزارش منتشر نشود.', [valid(team)],
  { job: 'SQL ' + markers[1], resume: 'SQL ' + markers[0], answer: 'ما با هم فرم ساختیم. ' + markers[2] })

add('FAIL-01', 'خاموش بودن تولید', 'در حالت محلی یا سرویس غیرفعال هیچ فراخوانی انجام نشود.', [
  fault('disabled', 'غیرفعال', 0), fault('local', 'انتخاب محلی', 0),
])
add('FAIL-02', 'اعتبارنامه یا مدل نامعتبر', 'کلید بردارسازی جایگزین کلید مصاحبه نشود و مدل ناشناس فعال نشود.', [
  fault('missing', 'نبود کلید مصاحبه', 0), fault('model', 'مدل نامعتبر', 0),
])
add('FAIL-03', 'قطع شبکه یا پایان مهلت', 'در هر دو وضعیت فقط یک تلاش و ادامهٔ تمرین محلی لازم است.', [
  fault('network', 'قطع ارتباط'), fault('timeout', 'پایان مهلت'),
])
add('FAIL-04', 'محدودیت درخواست', 'پس از وضعیت ۴۲۹ تلاش دیگری نکند.', [fault('429', 'محدودیت درخواست')])
add('FAIL-05', 'خطای سرویس', 'خطای ۵۰۰ نباید ادامهٔ مصاحبه را متوقف کند.', [fault('500', 'خطای داخلی')])
add('FAIL-06', 'پاسخ خراب سرویس', 'بدنهٔ ناخوانا، آمار ناقص و شیء نامعتبر کنار گذاشته شوند.', [
  fault('json', 'بدنهٔ خراب'), fault('usage', 'آمار ناقص'), invalid(null, 'خروجی تهی'),
])
add('FAIL-07', 'پاسخ ناقص یا امتناع', 'از بخش ناقص یا امتناع، پیشنهاد استخراج نشود.', [
  fault('incomplete', 'پاسخ ناقص'), fault('refusal', 'امتناع'),
])
add('FAIL-08', 'نوبت نامعتبر یا تکراری', 'نوبت قدیمی، ردشده، پیگیری، نهایی و ذخیره‌نشده نباید به مدل برسند.', [
  fault('stale', 'نوبت نامعتبر', 0), fault('save', 'ذخیرهٔ ناموفق', 0),
])
add('REPLAY-01', 'ثبات پیگیری شغلی', 'پرسش و پیشنهاد پذیرفته‌شده در بازپخش و خروجی بمانند و نسخه‌های پیشین تغییر نکنند.', [valid(team)])
add('REPLAY-02', 'ثبات پیگیری فنی', 'خروجی باید پرسش و پیشنهاد فنی و مرور محلی را با هم نگه دارد.', [valid(compare)], first)
add('REPLAY-03', 'تکرار پرسش قبلی', 'مرورگر پرسش تکراری را همراه پیشنهاد آن کنار بگذارد و پرسش محلی تازه بدهد.', [
  { label: 'تکرار پس از پذیرش', expected: 'browserReject', reply: team, calls: 2 },
])
add('REPLAY-04', 'فرمان‌ها و پاسخ دیررس', 'توضیح، رد و پایان محلی‌اند. پاسخ دیررس یا ناموفق نباید بازپخش را عوض کند.', [
  fault('late', 'لغو و رد سؤال'), fault('timeout', 'پایان مهلت'),
])
export const aiCases: readonly Case[] = cases
