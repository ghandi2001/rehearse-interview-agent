import test from 'node:test'
import assert from 'node:assert/strict'
import { interviewReport } from '../src/interviewReport'
import { interview, type Setup } from '../src/agent'

const setup: Setup = { language: 'fa', job: 'SQL', resume: 'SQL', length: 4 }
test('Persian export keeps numbering, skipped text and the accepted opening suggestion', () => {
  const text = interviewReport([
    { question: 'چه کردید؟', answer: 'گزارش ساختم.', topic: 'SQL', kind: 'match', feedback: 'نتیجه را شرح دهید.' },
    { question: 'نتیجه چه بود؟', skipped: true, topic: 'SQL', kind: 'action', followUp: true },
  ], setup)
  assert.equal(text, '۱. چه کردید؟\nگزارش ساختم.\nنکتهٔ تمرینی — پیشنهاد هوش مصنوعی برای پاسخ اولیه — نتیجه را شرح دهید.' +
    '\n\n۲. نتیجه چه بود؟\nبدون پاسخ\nنکتهٔ تمرینی — این سؤال را با مثالی از یک پروژه یا دورهٔ آموزشی دوباره تمرین کنید.')
})
test('technical export combines keyword review across both turns once', () => {
  const tech: Setup = { ...setup, mode: 'technical', role: 'react', level: 'mid', job: 'React.memo' }
  const result = interview(tech, ['مرجع ورودی', 'مقایسه', 'پایان مصاحبه'])
  const text = interviewReport(result.turns, tech)
  assert.match(text, /^تطبیق واژه‌ها برای مرور است/)
  assert.match(text, /واژه‌های دیده‌شده در پاسخ‌ها — مرجع، مقایسه/)
  assert.equal(text.split('مرور سؤال فنی').length, 2)
  assert.ok(text.endsWith(result.turns[1].question + '\nمقایسه'))
})
