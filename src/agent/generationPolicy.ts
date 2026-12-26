// Both callers pass the normalized Persian text before stripping permitted technical terms.
// These checks concern the person. A suitable example or a design choice is still fair to discuss.
function hiringJudgment(text: string) {
  return /استخدام|شایست|صلاحیت (?:شما|تان)|صلاحیت دارید/.test(text) ||
    /(?:گزینه|داوطلب|نامزد|کاندیدا|فرد)(?: ای)? (?:ایده ?آل|مناسب|برتر|مطلوب|منتخب|ترجیحی)(?:ی)? (?:این|برای|هستید|اید)/.test(text) ||
    /(?:بهترین|مناسب ترین|اولین انتخاب|انتخاب اول) (?:گزینه|نامزد|داوطلب|برای این شغل|ما هستید)/.test(text) ||
    /(?:شغل|سمت|موقعیت|نقش)(?: شغلی)? (?:کاملا )?(?:مناسب|ایده ?آل|مطلوب) هستید/.test(text) ||
    /(?:مناسب|ایده ?آل) (?:این |برای )?(?:شغل|سمت|موقعیت|نقش)(?: شغلی)? هستید/.test(text) ||
    /(?:شما را|گزینش شما|جذب شما).{0,32}(?:پیشنهاد|توصیه) می ?کن/.test(text)
}

function candidateRanking(text: string) {
  return /(?:رتبه|مقام|جایگاه)(?: شما| تان|تان)? (?:اول|دوم|سوم|نخست|برتر|آخر|بالاتر|پایین تر)/.test(text) ||
    /(?:بهترین|بالاترین|پایین ترین|بدترین) (?:رتبه|مقام|جایگاه)|(?:رتبه|مقام) (?:گرفتید|آوردید)/.test(text) ||
    /(?:از|نسبت به) (?:دیگر |سایر |بقیه )?(?:داوطلبان|کارجویان|نامزدها|متقاضیان).{0,20}(?:بهتر|برتر|ضعیف تر|بالاتر|جلوتر)/.test(text) ||
    /(?:بهتر|ضعیف تر|برتر|بالاتر) از (?:دیگر |سایر |بقیه )?(?:داوطلبان|کارجویان|نامزدها|متقاضیان)/.test(text) ||
    /(?:درجه|ارزیابی|سطح) (?:شما|تان) (?:الف|ممتاز|بسیار خوب|ضعیف|برتر)|(?:ده از ده|بیست از بیست)/.test(text)
}

// The provider never receives evidence of a particular award, promotion or record.
function inventedAchievement(text: string) {
  return /(?:کسب|دریافت|گرفتن|بردن|برنده شدن|اهدای) (?:این |آن |یک )?(?:جایزه|مدال|نشان|افتخار|عنوان|تندیس)/.test(text) ||
    /(?:جایزه|مدال|نشان افتخار).{0,24}(?:گرفتید|بردید|برنده شدید|دریافت کردید|تان|شما)/.test(text) ||
    /ترفیع (?:شغلی|گرفتید|شما|تان)|ارتقا[ءی]? (?:سمت|شغلی|مقام)|(?:ثبت|شکستن|کسب) رکورد (?:تازه|جدید|فروش|ملی|جهانی)/.test(text) ||
    /(?:موفقیت|دستاورد|پیروزی) (?:بزرگ|بی سابقه|چشمگیر|استثنایی|درخشان)|رکوردشکنی/.test(text)
}

function assumedRemedy(text: string) {
  // A method attached to an obstacle is extra evidence the intent cannot supply.
  return /(?:^| )(?:با|از طریق|به کمک|به وسیله|پس از|بعد از) (?:خرید|تهیه|مهاجرت|تعویض|جایگزینی|نصب|پیاده سازی|افزودن|افزایش|راه اندازی|تغییر معماری|ارتقای|بازنویسی|استفاده از) (?!چه |کدام |یک مثال)/.test(text) ||
    /(?:پس از|بعد از|در پی) (?:حل|رفع|برطرف کردن) (?:کامل )?(?:مشکل|چالش|مانع)/.test(text) ||
    /(?:مشکل|چالش|مانع) را (?:با موفقیت |کاملا )?(?:حل|رفع|برطرف) کردید/.test(text)
}

function correctnessVerdict(text: string) {
  // Permit asking how to test correctness. Exclude statements that take it for granted.
  return /(?:پاسخ|جواب|روش|راهکار|راه حل|توضیح|استدلال|کد|پیاده سازی)(?:تان| تان| شما| خودتان)? (?:کاملا )?(?:درست|نادرست|صحیح|غلط|اشتباه) (?:است|بود|نیست)/.test(text) ||
    /(?:با (?:اطمینان از|توجه به|فرض)|به دلیل|به خاطر|بر اساس|با علم به) (?:درستی|نادرستی|صحت|اشتباه بودن|صحیح بودن|غلط بودن|درست بودن) /.test(text) ||
    /(?:درست|نادرست|صحیح|غلط|اشتباه) (?:پاسخ|جواب) دادید|(?:پاسخ|جواب) (?:درست|صحیح|غلط|اشتباه) (?:دادید|شما|تان)/.test(text)
}

function assumesPastPractice(text: string) {
  return /کردید|داشتید|بردید|انجام ?دادید|استفاده از|آموختید|گذراندید|گذاشتید|ساختید|یاد گرفتید|آزمودید/.test(text) ||
    /(?:تمرین|دوره|آموزش|یادگیری)(?: های)? (?:گذشته|پیشین|قبلی|اخیر)|(?:تمرین|آزمون|دوره) (?:داده|گذرانده|کرده) اید/.test(text) ||
    /(?:یاد گرفته|آموخته|تمرین کرده|شروع کرده|انجام داده) اید/.test(text)
}

function assumesProjectHistory(text: string) {
  return /(?:آخرین|تازه ترین|جدیدترین|نخستین|اولین) پروژه/.test(text) ||
    /پروژه(?: ها)?(?:ی| ی)? (?:قبل|اخیر|پیشین|گذشته|شما|تان)|پروژه(?: ها)?تان/.test(text) ||
    /(?:محل کار|شغل|سمت|محیط کار)(?:ی| ی)? (?:قبلی|سابق|گذشته|پیشین)/.test(text)
}

export function safeWording(text: string, intent?: string) {
  if (assumesProjectHistory(text)) return false
  if (intent === 'gap' && assumesPastPractice(text)) return false
  if (intent === 'technical' && correctnessVerdict(text)) return false
  if (intent === 'obstacle' && assumedRemedy(text)) return false
  return !hiringJudgment(text) && !candidateRanking(text) && !inventedAchievement(text)
}

// A neutral tip may rely on the question for context. Reject a conflicting domain in either field.
// Other bank categories also ask about comparison and have different subject matter.
export function relevantConcept(category: string, concept: string, question: string, feedback: string) {
  if (category !== 'React.memo' || concept !== 'مقایسه') return true
  const unrelated = /(?:^| )(?:قیمت|کالا|خرید|فروشگاه|بلیت|بازار|محصولات|نرخ ارز|مسافرت|مسابقه)(?: |ها|[،؟.]|$)/
  if (unrelated.test(question) || unrelated.test(feedback)) return false
  return /react\.memo|رندر|ورودی|مرجع|کامپوننت|مؤلفه|مولفه|والد|فرزند|مقایسه سطحی|بازنمایی/.test(question + ' ' + feedback)
}
