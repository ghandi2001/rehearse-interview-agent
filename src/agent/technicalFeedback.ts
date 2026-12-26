import { phraseMatcher } from './topics'
import type { Question } from './questionBank'

const synonyms: Record<string, string[]> = {
  مرجع: ['reference', 'ref', 'رفرنس'],
  مقایسه: ['comparison', 'compare', 'مقایسه کردن'],
  کش: ['cache'],
  ایندکس: ['index', 'شاخص', 'نمایه'],
  حافظه: ['memory'],
  لغو: ['cancel', 'abort'],
  صف: ['queue'],
  شناسه: ['id', 'identifier'],
  کلید: ['key'],
  پارتیشن: ['partition'],
  تأخیر: ['تاخیر', 'latency'],
  قفل: ['lock'],
  تابع: ['function'],
  label: ['برچسب'],
  id: ['شناسه'],
  padding: ['فاصله داخلی', 'پدینگ'],
  border: ['حاشیه', 'بوردر'],
  والد: ['parent'],
  هدف: ['target'],
  هش: ['hash'],
  داده: ['data'],
  بردار: ['vector'],
  بازیابی: ['retrieval'],
  رشته: ['string', 'thread'],
  اتصال: ['connection'],
  مقدار: ['value'],
  وضعیت: ['state', 'status'],
  زمان: ['time'],
  شاخص: ['index'],
}

export function technicalFeedback(q: Question, answer: string) {
  const matches = phraseMatcher(answer)
  const found: string[] = [],
    missing: string[] = []
  for (const term of q.expected_concepts) {
    const seen = [term, ...(synonyms[term] ?? [])].some(matches)
    if (seen) found.push(term)
    else missing.push(term)
  }
  const probe = missing.length ? q.expected_concepts.indexOf(missing[0]) : 2
  return {
    found, missing, followUp: q.follow_ups[probe],
    matched: q.expected_concepts.map((term) => found.includes(term)),
  }
}
