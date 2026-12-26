import { questionById } from './agent/questionBank'
import { technicalFeedback } from './agent/technicalFeedback'
import sources from './data/sources.json'
import { interpret, type Setup, type Turn } from './agent'
import { fa, sessionText as t } from './i18n/fa'
import { faNumber as n } from './lib/persian'

export function tip(turn: Turn, turns: Turn[], catalog: Setup['catalog']) {
  const suggestion = turn.feedback ? fa.aiNote + ' — ' + turn.feedback : ''
  if (turn.questionId) {
    const q = questionById(turn.questionId, catalog)!
    const combined = turns
      .filter((t) => t.questionId === q.id && !t.skipped)
      .map((t) => t.answer)
      .join(' ')
    const { found, missing } = technicalFeedback(q, combined)
    const source =
      q.source.dataset === 'landthelab'
        ? sources.landthelab
        : q.source.dataset === 'interviewforge'
          ? sources.interviewforge
          : null
    return [
      suggestion,
      found.length && t.found + ' — ' + found.join('، '),
      missing.length && t.missing + ' — ' + missing.join('، '),
      t.reference + ' — ' + q.reference_answer_fa,
      source
        ? t.adaptation + ' ' + source.author + ' · ' + source.license + ' · ' + n(q.source.row!)
        : t.original,
      q.reported_frequency &&
        t.reported + ' — ' + (q.reported_frequency === 'High' ? t.high : t.veryHigh),
    ]
      .filter(Boolean)
      .join('\n')
  }

  return suggestion || t.tips[turn.skipped ? 'skipped' : interpret(turn.answer!)]
}

export function interviewReport(turns: Turn[], setup: Setup) {
  const technical = setup.mode === 'technical'
  return (
    (technical ? t.disclaimer + '\n\n' : '') +
    turns
      .map(
        (turn, i) =>
          n(i + 1) +
          '. ' +
          turn.question +
          '\n' +
          (turn.skipped ? t.skipped : turn.answer) +
          (technical && turn.followUp
            ? ''
            : '\n' +
              (technical ? t.technicalTip : t.practiceTip) +
              ' — ' +
              tip(turn, turns, setup.catalog)),
      )
      .join('\n\n')
  )
}
