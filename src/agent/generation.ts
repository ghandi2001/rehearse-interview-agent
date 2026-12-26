import { relevantConcept, safeWording } from './generationPolicy'
import type { Turn } from './index'
import type { Intent } from './classifier'
import type { Question } from './questionBank'
import { technicalFeedback } from './technicalFeedback'
import { normalize } from '../lib/persian'

export type Generated = Readonly<{ follow_up: string; feedback: string }>

const topics: Record<Intent, RegExp> = {
  team: /نقش|سهم|خودتان|مسئولیت|فردی|شخصی/,
  action: /نتیجه|پیامد|اثر|تغییر|حاصل/,
  impact: /اندازه|سنج|معیار|مقایسه|شاخص|ارزیابی/,
  obstacle: /چالش|مشکل|مانع|حل|دشوار/,
  gap: /یادگیری|آموختن|تمرین|یاد بگیر/,
  vague: /مثال|نمونه|مشخص/,
}

// Construct from the deterministic follow-up. Never serialize the turn itself.
export function generationFields(next: Turn, turn: number) {
  if (!next.followUp || !Number.isInteger(turn) || turn < 1 || turn >= 8) return
  if (next.questionId) return { turn }
  if (Object.hasOwn(topics, next.kind)) return { turn, intent: next.kind }
}

const comparable = (text: string) => normalize(text).replace(/[\p{P}\s]/gu, '')
export function repeated(question: string, turns: Turn[]) {
  return turns.some((t) => comparable(t.question) === comparable(question))
}

// Validate snapshots as well as network replies. Only two display strings survive.
export function validated(
  raw: unknown, next: Turn, turns: Turn[], q?: Question,
): Generated | null {
  if (!raw || typeof raw !== 'object' || Object.keys(raw).sort().join() !== 'feedback,follow_up')
    return null
  const { follow_up: question, feedback } = raw as Generated
  for (const text of [question, feedback]) {
    if (typeof text !== 'string' || text.length > 220 || text.trim() !== text ||
        /[\r\n\t\u200e\u200f\u202a-\u202e\u2066-\u2069]/.test(text) ||
        (text.match(/[آ-ی]/g) ?? []).length < 8) return null
    let plain = normalize(text)
    if (!safeWording(plain, q ? 'technical' : next.kind)) return null
    if (q) {
      for (const term of [q.category, ...q.expected_concepts].sort((a, b) => b.length - a.length))
        plain = plain.replaceAll(normalize(term), '')
    }
    if (/[^\u0621-\u063a\u0641-\u0655\u067e\u0686\u0698\u06a9\u06af\u06cc\u06c0،؟«»(). ]/.test(plain) ||
        /امتیاز|نمره|قبول|رد شد|رزومه|سابقه|حقوق|شرکت|تسلط دارید|مهارت دارید|تجربه دارید|تجربه تان|پروژه قبلی|پروژه اخیر|آخرین پروژه|پروژه تان|انجام داده اید|موفق بوده|عالی|اشتباه است|پاسخ شما/.test(plain) ||
        plain.replace(/[.]$/, '').includes('.'))
      return null
  }
  if (!/^[^؟]+؟$/.test(question) || feedback.includes('؟') ||
      !/ید\.?$/.test(feedback) || repeated(question, turns)) return null
  if (q) {
    const review = technicalFeedback(q, turns.at(-1)?.answer ?? '')
    const targets = review.missing.length ? review.missing.slice(0, 1) : q.expected_concepts
    if (!targets.some((term) => question.includes(term) && feedback.includes(term) &&
      relevantConcept(q.category, term, normalize(question), normalize(feedback)))) return null
  } else {
    const topic = topics[next.kind as Intent]
    if (!topic?.test(question) || !topic.test(feedback)) return null
    if (next.kind === 'gap' && /کردید|داشتید|بردید|انجام دادید|استفاده از/.test(question)) return null
  }
  return Object.freeze({ follow_up: question, feedback })
}
