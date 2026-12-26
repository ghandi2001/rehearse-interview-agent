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

export function safeWording(text: string) {
  return !hiringJudgment(text)
}
