import { repeated, validated, type Generated } from './generation'
import { selectQuestions, type Level, type Question } from './questionBank'
import { technicalFeedback } from './technicalFeedback'
import { faNumber, normalize } from '../lib/persian'
import { probesFa, generalFa, commandsFa, restateFa } from './fa'
import { classify, type Intent } from './classifier'
import { topics, requirements, evidence, requirementsFa, evidenceFa } from './topics'

export type Version = 1 | 2 | 3 | 4
export interface Setup {
  ai?: boolean
  generated?: Readonly<Record<number, Generated | null>>
  language?: 'en' | 'fa'
  mode?: 'practice' | 'technical'
  role?: string
  level?: Level
  offset?: number
  catalog?: Question[]
  ranking?: 'keyword' | 'semantic' | 'hybrid'
  availableRoles?: import('./roleDetector').Role[]
  job: string
  resume: string
  length: number
}
export interface Turn {
  questionId?: string
  question: string
  topic: string
  kind: string
  feedback?: string
  answer?: string
  skipped?: boolean
  followUp?: boolean
}
export interface Result {
  turns: Turn[]
  done: boolean
  message: string
}
const general = [
  'Which experience best prepared you for the responsibilities of this role?',
  'Tell me about a time you had to make a decision with limited information. What guided you?',
  'How did you handle a disagreement with a teammate on a recent project?',
  'What did you do when two important deadlines competed for your attention?',
  'Which part of this role would stretch your skills the most?',
]
function opening(setup: Setup, position: number, version: Version): Turn {
  if (setup.language === 'fa') {
    const list = version === 1 ? topics(setup.job) : requirementsFa(setup.job)
    const topic = list[position]
    if (!topic)
      return {
        kind: 'general',
        topic: 'تجربهٔ کاری',
        question: generalFa[(position - list.length) % generalFa.length],
      }
    const kind =
      version === 1
        ? setup.resume.toLowerCase().includes(topic.toLowerCase())
          ? 'match'
          : 'assumed'
        : evidenceFa(setup.resume, topic)
    const questions = {
      match: 'در رزومه‌تان از ' + topic + ' نام برده‌اید. می‌توانید مثالی از کاربرد آن در کارتان بزنید؟',
      assumed: 'در آخرین پروژه چطور از ' + topic + ' استفاده کردید؟',
      requirement: 'آیا تا به حال در یک پروژهٔ شخصی یا شغلی با ' + topic + ' کار کرده‌اید؟',
      gap: 'برای یادگیری ' + topic + ' چه قدمی برمی‌دارید؟',
      learning: 'در مسیر یادگیری ' + topic + ' تا امروز چه تمرینی انجام داده‌اید؟',
    }
    return { topic, kind, question: questions[kind] }
  }
  const list = version === 1 ? topics(setup.job) : requirements(setup.job)
  const topic = list[position]
  if (!topic)
    return {
      topic: 'Experience',
      kind: 'general',
      question: general[(position - list.length) % general.length],
    }
  if (version >= 2) {
    const kind = evidence(setup.resume, topic)
    const questions = {
      match: 'Your résumé mentions ' + topic + '. How have you applied it in a specific project?',
      requirement:
        'This role involves ' + topic + '. Have you used ' + topic + ' before, even outside of work?',
      gap: 'What would be your first step in learning ' + topic + ' for this role?',
      learning: 'You mentioned learning ' + topic + '. What have you tried so far?',
    }
    return { topic, kind, question: questions[kind] }
  }
  const match = setup.resume.toLowerCase().includes(topic.toLowerCase())
  const question = match
    ? 'Your résumé mentions ' + topic + '. How have you applied it in a specific project?'
    : 'How did you use ' + topic + ' in your last project?'
  return { topic, kind: match ? 'match' : 'requirement', question }
}
const probes: Record<Intent, string> = {
  gap: 'How would you approach learning this skill for the role?',
  team: 'What was your individual contribution to that team effort?',
  action: 'What was the outcome of your work?',
  impact: 'How did you measure the impact of that change?',
  obstacle: 'How did you respond to that challenge?',
  vague: 'Could you share a specific example?',
}

const complete = (turns: Turn[], fa = false): Result => ({
  turns,
  done: true,
  message: fa
    ? 'مصاحبه به پایان رسید. ممنون از وقتی که گذاشتید.'
    : 'Thank you. Your practice interview is complete.',
})
const skip =
  /^(?:please )?(?:skip|pass|next)(?: (?:this one|this question|question))?(?:,? please)?[.!]?$/i
const stop = /^(?:please )?(?:stop|end|finish|quit)(?: (?:the |this )?interview)?(?:,? please)?[.!]?$/i
const clarify =
  /^(?:(?:can|could|would) you |please )?(?:rephrase|repeat|clarify)(?: (?:that|this|the question))?[?.!]?$/i

export function interpret(answer: string) {
  const intent = classify(answer)
  if (/[\u0600-\u06ff]/.test(answer)) {
    const text = normalize(answer)
    if (
      /^(?:نه|خیر)(?:$|[،,.! ]|؟)|ندارم|نکرده ام|کار نکردم|بلد نیستم|نمی دانم|نمی توانم|نمی دونم|تجربه نداشتم/.test(
        text,
      )
    )
      return 'gap'
    if (intent === 'obstacle' || /شکست|با مشکل|اختلاف نظر/.test(text)) return 'obstacle'
    if (
      /(?:^| )(?:ما|تیم ما|گروه ما|تیممان)(?: |$)|کردیم|دادیم|ساختیم|توانستیم|\bwe\b/.test(text) &&
      !/(^| )(من|خودم)( |$)/.test(text)
    )
      return 'team'
    if (/\d+(?:\.\d+)?\s*(?:%|درصد|ثانیه|ساعت|دقیقه|تومان)/.test(text)) return 'impact'
  }
  if (
    /^(?:no[,.! ]|no$)|\b(?:never (?:used|tried|worked)|no experience|haven['’]t used|have not used)\b/i.test(
      answer,
    )
  )
    return 'gap'
  if (intent === 'obstacle') return intent
  if (/\b(we|our team)\b/i.test(answer) && !/\bI\b/i.test(answer)) return 'team'
  if (/\d+(?:[.,]\d+)?\s*(?:%|percent|hours?|minutes?|seconds?|ms\b)|[$€£]\d/i.test(answer))
    return 'impact'
  return intent
}

function followUpFa(turn: Turn, answer: string, previous: Turn[]): Turn {
  const { topic } = turn
  const kind = interpret(answer)
  const metric = normalize(answer).match(/(\d+(?:\.\d+)?)\s*(?:%|درصد)/)?.[1]
  const other = requirementsFa(answer).find((s) => s !== topic)
  const repeat = previous.some((t) => t.followUp && t.kind === kind)
  const general = topic === 'تجربهٔ کاری'
  let question = repeat ? restateFa[kind] : probesFa[kind]
  if (kind === 'impact' && metric) {
    question =
      'این تغییر ' + faNumber(Number(metric)) + '٪ را چطور اندازه گرفتید و با چه مقداری مقایسه کردید؟'
  } else if (kind === 'gap' && !general) {
    question = other
      ? 'چه چیزی از تجربهٔ کار با ' + other + ' به یادگیری ' + topic + ' کمک می‌کند؟'
      : 'برای یادگیری ' + topic + ' از کجا شروع می‌کنید؟'
  } else if (kind === 'vague' && !general && !repeat) {
    question = 'می‌توانید یک مثال مشخص از تجربه‌تان با ' + topic + ' بزنید؟'
  }
  return { kind, topic, question, followUp: true }
}

function followUp(turn: Turn, answer: string, previous: Turn[]): Turn {
  const { topic } = turn
  const kind = interpret(answer)
  const other = requirements(answer).find((name) => name !== topic)
  const metric = answer.match(/\d+(?:[.,]\d+)?\s*(?:%|percent)/i)?.[0]
  const repeat = previous.some((t) => t.followUp && t.kind === kind)
  const subject = topic === 'Experience' ? 'that experience' : topic
  const options = {
    team: repeat ? 'Which decision on that team was yours to make?' : probes.team,
    impact: metric
      ? 'How did you measure the ' + metric + ' change, and what was your baseline?'
      : repeat
        ? 'How did you isolate the effect of your work?'
        : probes.impact,
    obstacle: repeat
      ? 'What would you do differently if the same issue came up again?'
      : probes.obstacle,
    action: repeat ? 'How did you know your approach was working?' : probes.action,
    vague: repeat
      ? 'Can you walk me through one concrete task related to ' + subject + '?'
      : 'Could you share a specific example that illustrates ' + subject + '?',
    gap:
      other && topic !== 'Experience'
        ? 'What could you transfer from your work with ' + other + ' to learning ' + topic + '?'
        : topic === 'Experience'
          ? 'Which related experience could you draw on instead?'
          : 'How would you approach learning ' + topic + ' for this role?',
  }
  return { topic, kind, question: options[kind], followUp: true }
}

export function interview(setup: Setup, answers: string[] = [], version: Version = 4): Result {
  const turns: Turn[] = []
  const bank = version >= 3 && setup.mode === 'technical' ? selectQuestions(setup) : undefined
  const fa =
    !!bank ||
    setup.language === 'fa' ||
    (setup.language === undefined && /[\u0600-\u06ff]/.test(setup.job + setup.resume))
  if (fa) setup = { ...setup, language: 'fa' }
  if (bank && !bank.length) return { turns, done: false, message: 'نقش شغلی را انتخاب کنید.' }
  if (!bank && (!setup.job.trim() || !setup.resume.trim()))
    return {
      turns,
      done: false,
      message: fa
        ? 'شرح شغل و رزومه را وارد کنید.'
        : 'Please provide both a job description and a résumé.',
    }
  let position = 0
  function ask(): Turn {
    if (!bank) return opening(setup, position, version)
    const q = bank[position]
    return { question: q.question_fa, topic: q.category, questionId: q.id, kind: 'technical' }
  }
  let next = ask()
  for (const raw of answers) {
    const answer = raw.trim()
    if (!answer) break
    if (version >= 3) {
      const command = fa ? normalize(answer) : answer
      if (stop.test(answer) || (fa && commandsFa.stop.test(command))) return complete(turns, fa)
      if (fa && (commandsFa.clarify.test(command) || clarify.test(answer))) {
        if (bank) {
          const q = bank[position]
          const prompt = next.followUp
            ? technicalFeedback(q, turns.at(-1)!.answer!).followUp
            : q.question_fa
          next = { ...next, question: q.hint_fa + ' ' + prompt }
          continue
        }
        if (version >= 4 && !next.followUp && next.kind === 'requirement') {
          next = { ...next, question: 'آیا با ' + next.topic + ' کار کرده‌اید؟' }
          continue
        }
        const subject = next.topic === 'تجربهٔ کاری' ? 'این شغل' : next.topic
        next = {
          ...next,
          question:
            'به زبان ساده‌تر، ' +
            (next.followUp
              ? restateFa[next.kind as Intent]
              : 'چه تجربه‌ای در زمینهٔ ' + subject + ' دارید؟'),
        }
        continue
      }
      if (clarify.test(answer)) {
        const subject = next.topic === 'Experience' ? 'a relevant task' : next.topic
        next = {
          ...next,
          question: next.followUp
            ? 'In other words, ' + probes[next.kind as Intent].toLowerCase()
            : 'In other words, what experience, if any, do you have with ' + subject + '?',
        }
        continue
      }
      const skipped = skip.test(answer) || (fa && commandsFa.skip.test(command))
      turns.push({ ...next, answer, skipped })
      if (turns.length >= setup.length) return complete(turns, fa)
      if (skipped || next.followUp) {
        position++
        if (bank && position >= bank.length) return complete(turns, fa)
        next = ask()
      } else if (bank) {
        next = { ...next, followUp: true, question: technicalFeedback(bank[position], answer).followUp }
      } else next = (fa ? followUpFa : followUp)(next, answer, turns)
      if (version >= 4 && fa && next.followUp) {
        const snapshot = setup.ai && setup.generated?.[turns.length]
        const generated = validated(snapshot, next, turns, bank?.[position])
        if (generated) {
          next = { ...next, question: generated.follow_up }
          turns.at(-1)!.feedback = generated.feedback
        } else if (!bank && repeated(next.question, turns)) {
          // When a category recurs, keep the fallback unique even without generation.
          const cue = restateFa[next.kind as Intent]
          next = { ...next, question: 'دربارهٔ ' + next.topic + '، ' + cue }
          if (repeated(next.question, turns))
            next.question = 'در ادامهٔ پاسخ ' + faNumber(turns.length) + '، ' + cue
        }
      }
      continue
    }
    turns.push({ ...next, answer })
    if (turns.length >= setup.length) return complete(turns, fa)
    if (turns.length % 2 === 0) next = opening(setup, ++position, version)
    else {
      const kind = classify(answer)
      next = { kind, topic: next.topic, question: fa ? probesFa[kind] : probes[kind] }
    }
  }
  return { turns: [...turns, next], done: false, message: next.question }
}
