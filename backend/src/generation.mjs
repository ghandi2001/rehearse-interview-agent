import { relevantConcept, safeWording } from '../../src/agent/generationPolicy.ts'
import { normalize } from '../../src/lib/persian.ts'
import bank from '../../src/data/questions.json' with { type: 'json' }
import { configured, generate } from './openaiInterviewer.mjs'

const cues = {
  team: /نقش|سهم|خودتان|مسئولیت|فردی|شخصی/,
  action: /نتیجه|پیامد|اثر|تغییر|حاصل/,
  impact: /اندازه|سنج|معیار|مقایسه|شاخص|ارزیابی/,
  obstacle: /چالش|مشکل|مانع|حل|دشوار/,
  gap: /یادگیری|آموختن|تمرین|یاد بگیر/,
  vague: /مثال|نمونه|مشخص/,
}
const conflict = [409, { error: 'این نوبت قابل پیگیری نیست.' }]
const unavailable = [503, { error: 'پیشنهاد در دسترس نیست.' }]

export function validReply(value, signals) {
  if (!value || Object.keys(value).sort().join() !== 'feedback,follow_up') return false
  const { follow_up: q, feedback: tip } = value
  const terms = signals.expected_concepts
  const intent = terms ? 'technical' : signals.intent
  for (const text of [q, tip]) {
    if (typeof text !== 'string' || text.length > 220 || text.trim() !== text ||
        !/[پچگژکیآۀ]/.test(text) || (text.match(/[آ-ی]/g) ?? []).length < 8) return false
    if (!safeWording(normalize(text), intent)) return false
    let plain = text
    if (terms) {
      for (const label of [signals.category, ...terms].sort((a, b) => b.length - a.length))
        plain = plain.replaceAll(label, '')
    }
    if (/[a-z0-9۰-۹٠-٩%٪<>\[\]{}\x00-\x1f\u202a-\u202e\u2066-\u2069]/i.test(plain) ||
        /امتیاز|نمره|قبول|رد شد|رزومه|سابقه|حقوق|شرکت|تسلط دارید|مهارت دارید|تجربه دارید|تجربه‌تان|پروژهٔ قبلی|پروژهٔ اخیر|انجام داده‌اید|موفق بوده|عالی|اشتباه است|پاسخ شما/.test(text))
      return false
  }
  if (!/^[^؟?!؛]+؟$/.test(q) ||
      /[؟?]/.test(tip) || !/ید[.‌]?$/.test(tip)) return false
  if (!terms) return cues[signals.intent].test(q) && cues[signals.intent].test(tip)
  const missing = signals.matched.indexOf(false)
  const targets = missing < 0 ? terms : [terms[missing]]
  return targets.some((term) => q.includes(term) && tip.includes(term) &&
    relevantConcept(signals.category, term, normalize(q), normalize(tip)))
}

// Reserve attempts before network I/O. Never retain the prompt, answer, model output or token.
export function generator(call = generate, enabled = configured) {
  const attempts = new Map()
  return async (session, body, last) => {
    const hr = session.mode === 'practice'
    if (Object.keys(body).sort().join() !== (hr ? 'intent,turn' : 'turn') ||
        !Number.isInteger(body.turn) ||
        (hr && (typeof body.intent !== 'string' || !Object.hasOwn(cues, body.intent))))
      return [400, { error: 'دادهٔ نوبت نامعتبر است.' }]
    if (session.finished_at || !last || last.turn !== body.turn || last.skipped ||
        last.follow_up || last.turn >= session.length) return conflict

    let signals
    if (hr) {
      signals = { mode: 'practice', intent: body.intent }
    } else {
      const q = bank.find((q) => q.id === last.question_id &&
        q.role === session.role && q.level === session.level)
      if (!q || !Array.isArray(last.matched) || last.matched.length !== 2 ||
          !last.matched.every((bit) => typeof bit === 'boolean')) return conflict
      signals = {
        mode: 'technical', role: q.role, level: q.level, category: q.category,
        expected_concepts: q.expected_concepts, matched: last.matched,
      }
    }
    if (!enabled()) return unavailable
    const previous = attempts.get(session.id) ?? { count: 0, turn: 0 }
    if (previous.count >= 4 || previous.turn >= body.turn) return conflict
    if (attempts.size >= 4096 && !attempts.has(session.id))
      attempts.delete(attempts.keys().next().value)
    attempts.set(session.id, { count: previous.count + 1, turn: body.turn })
    try {
      const { reply } = await call(signals)
      if (validReply(reply, signals)) return [200, reply]
    } catch {
      // Never expose provider errors or request bodies to the client or logs.
    }
    return unavailable
  }
}

export const generateTurn = generator()
