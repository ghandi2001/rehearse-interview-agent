import { classify, type Intent } from './classifier'
import { topics, requirements, evidence } from './topics'

export type Version = 1 | 2 | 3
export interface Setup {
  job: string
  resume: string
  length: number
}
export interface Turn {
  question: string
  topic: string
  kind: string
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

const complete = (turns: Turn[]): Result => ({
  turns,
  done: true,
  message: 'Thank you. Your practice interview is complete.',
})
const skip =
  /^(?:please )?(?:skip|pass|next)(?: (?:this one|this question|question))?(?:,? please)?[.!]?$/i
const stop = /^(?:please )?(?:stop|end|finish|quit)(?: (?:the |this )?interview)?(?:,? please)?[.!]?$/i
const clarify =
  /^(?:(?:can|could|would) you |please )?(?:rephrase|repeat|clarify)(?: (?:that|this|the question))?[?.!]?$/i

export function interpret(answer: string) {
  const intent = classify(answer)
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

export function interview(setup: Setup, answers: string[] = [], version: Version = 3): Result {
  const turns: Turn[] = []
  if (!setup.job.trim() || !setup.resume.trim())
    return { turns, done: false, message: 'Please provide both a job description and a résumé.' }
  let position = 0
  let next = opening(setup, position, version)
  for (const raw of answers) {
    const answer = raw.trim()
    if (!answer) break
    if (version === 3) {
      if (stop.test(answer)) return complete(turns)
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
      const skipped = skip.test(answer)
      turns.push({ ...next, answer, skipped })
      if (turns.length >= setup.length) return complete(turns)
      next =
        skipped || next.followUp ? opening(setup, ++position, version) : followUp(next, answer, turns)
      continue
    }
    turns.push({ ...next, answer })
    if (turns.length >= setup.length)
      return { turns, done: true, message: 'Thank you. Your practice interview is complete.' }
    if (turns.length % 2 === 0) next = opening(setup, ++position, version)
    else {
      const kind = classify(answer)
      next = { kind, topic: next.topic, question: probes[kind] }
    }
  }
  return { turns: [...turns, next], done: false, message: next.question }
}
