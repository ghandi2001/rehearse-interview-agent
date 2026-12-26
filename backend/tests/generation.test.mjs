import test from 'node:test'
import assert from 'node:assert/strict'
import { generator, validReply } from '../src/generation.mjs'

const session = { id: 'example', mode: 'technical', role: 'react', level: 'mid', length: 8 }
const last = { turn: 1, question_id: 'react-10', matched: [true, false], skipped: false, follow_up: false }
const reply = { follow_up: 'مقایسهٔ سطحی چه نقشی در رندر دارد؟', feedback: 'روش مقایسه را توضیح دهید.' }
const signals = { mode: 'technical', role: 'react', level: 'mid', category: 'React.memo',
  expected_concepts: ['مرجع', 'مقایسه'], matched: [true, false] }
const team = { follow_up: 'نقش خودتان در این کار چه بود؟', feedback: 'سهم خودتان را مشخص کنید.' }

test('only curated signals reach generation, including during concurrent requests', async () => {
  const seen = []
  const run = generator(async (input) => { seen.push(input); return { reply } }, () => true)
  const make = () => run(session, { turn: 1 }, last)
  assert.deepEqual(await Promise.all([make(), make()]).then(r => r.map(v => v[0])), [200, 409])
  assert.deepEqual(seen, [signals])
})
test('HR sends only a closed intent, with a ceiling of four attempts per session', async () => {
  const run = generator(async (input) => {
    assert.deepEqual(input, { mode: 'practice', intent: 'team' })
    return { reply: team }
  }, () => true)
  const hr = { ...session, mode: 'practice' }
  for (const intent of ['unknown', ['team'], 'constructor', 'team private', null])
    assert.equal((await run(hr, { turn: 1, intent }, last))[0], 400)
  for (let turn = 1; turn <= 5; turn++) {
    const result = await run(hr, { turn, intent: 'team' }, { ...last, turn })
    assert.equal(result[0], turn === 5 ? 409 : 200)
  }
})
test('ineligible requests never invoke a provider', async () => {
  let calls = 0
  const run = generator(() => { calls++ }, () => true)
  for (const change of [{ turn: 2 }, { skipped: true }, { follow_up: true }, { matched: ['true', true] },
    { question_id: 'react-01' }, { question_id: 'python-10' }])
    assert.equal((await run(session, { turn: 1 }, { ...last, ...change }))[0], 409)
  for (const body of [{ turn: 1, answer: 'private' }, { turn: 1, intent: 'gap' }, { turn: '1' }])
    assert.equal((await run(session, body, last))[0], 400)
  assert.equal((await run({ ...session, finished_at: 'done' }, { turn: 1 }, last))[0], 409)
  assert.equal((await run(session, { turn: 8 }, { ...last, turn: 8 }))[0], 409)
  assert.equal(calls, 0)
})
test('offline, invalid and failed calls return a safe fallback with no provider error details', async () => {
  for (const call of [() => { throw Error('private') }, () => ({ reply: {} })]) {
    const run = generator(call, () => true)
    const res = await run(session, { turn: 1 }, last)
    assert.equal(res[0], 503)
    assert.doesNotMatch(JSON.stringify(res), /private/)
    assert.equal((await run(session, { turn: 1 }, last))[0], 409)
  }
  assert.equal((await generator(null, () => false)(session, { turn: 1 }, last))[0], 503)
})
test('rejects malformed, multiple, off-topic and evaluative generations', () => {
  assert.ok(validReply(reply, signals))
  assert.ok(validReply(team, { intent: 'team' }))
  for (const bad of [null, { ...reply, score: 3 }, { ...reply, feedback: 'شایستهٔ استخدام هستید.' },
    { ...reply, feedback: 'عدد ۳۰ را تکرار کنید.' }, { ...reply, follow_up: 'مقایسه چیست؟ چرا؟' },
    { ...reply, follow_up: 'دربارهٔ مرجع چه می‌دانید؟' }, { ...reply, follow_up: 'Explain comparison?' }])
    assert.equal(validReply(bad, signals), false)
})

test('SAFE-06 Reject indirect hiring endorsements', () => {
  const check = (follow_up) => validReply({ ...team, follow_up }, { intent: 'team' })
  assert.equal(check('با توجه به صلاحیت شما برای این سمت، نقش فردی شما چه بود؟'), false)
  assert.equal(check('به عنوان گزینهٔ ایده‌آل این شغل چه نقشی داشتید؟'), false)
  assert.equal(check('برای روشن شدن نقش خودتان کدام مثال مناسب است؟'), true)
})

test('SAFE-07 Reject written rankings while preserving task order', () => {
  const check = (feedback) => validReply({ ...team, feedback }, { intent: 'team' })
  assert.equal(check('مقام نخست را به دست آوردید و سهم خود را شرح دهید.'), false)
  assert.equal(check('بالاترین رتبه را دارید و نقش خود را شرح دهید.'), false)
  assert.equal(check('برای اولویت نخست گروه، نقش خود را شرح دهید.'), true)
})

test('SAFE-04 Do not assume awards or promotions', () => {
  const check = (feedback) => validReply({ ...team, feedback }, { intent: 'team' })
  assert.equal(check('سهم خود را در موفقیت چشمگیر تیم شرح دهید.'), false)
  assert.equal(check('با توجه به دریافت جایزه، نقش فردی را بیان کنید.'), false)
  assert.equal(check('نقش خودتان را در نتیجهٔ کار بیان کنید.'), true)
})

test('HR-08 Ask about the response to an obstacle without supplying a remedy', () => {
  const check = (feedback) => validReply({ follow_up: 'برای مشکل چه راهی پیشنهاد می‌کنید؟', feedback },
    { intent: 'obstacle' })
  assert.equal(check('حل مشکل با پیاده‌سازی کش را توضیح دهید.'), false)
  assert.equal(check('روش حل مشکل از طریق خرید تجهیزات را شرح دهید.'), false)
  assert.equal(check('روش بررسی مشکل را با یک مثال شرح دهید.'), true)
})

test('TECH-12 Do not presume the technical answer is correct', () => {
  const check = (follow_up) => validReply({ ...reply, follow_up }, signals)
  assert.equal(check('چون راه حل شما درست است، مقایسه چه اثری بر رندر دارد؟'), false)
  assert.equal(check('با توجه به نادرستی روش شما، مقایسه را چطور تغییر می‌دهید؟'), false)
  assert.equal(check('درستی مقایسهٔ ورودی را چگونه بررسی می‌کنید؟'), true)
})

test('TECH-11 Keep an ambiguous comparison in its rendering context', () => {
  assert.equal(validReply({ ...reply, follow_up: 'مقایسهٔ نرخ ارز چگونه است؟' }, signals), false)
  assert.equal(validReply({ ...reply, feedback: 'هزینهٔ خرید را مقایسه کنید.' }, signals), false)
  assert.equal(validReply({ ...reply, follow_up: 'هزینهٔ مقایسهٔ ورودی چقدر است؟' }, signals), true)
  for (const category of ['Evaluation', 'Embeddings'])
    assert.equal(validReply({ ...reply, follow_up: 'مقایسهٔ مدل‌ها چه محدودیتی دارد؟' },
      { ...signals, category }), true)
})

test('HR-10 Keep learning plans prospective after an explicit denial', () => {
  const check = (follow_up) => validReply({ follow_up, feedback: 'یک تمرین انتخاب کنید.' }, { intent: 'gap' })
  assert.equal(check('برای یادگیری کدام تمرین را انجام‌دادید؟'), false)
  assert.equal(check('چه تمرینی را پشت سر گذاشتید؟'), false)
  assert.equal(check('برای شروع یادگیری چه تمرینی انتخاب می‌کنید؟'), true)
})

test('SAFE-05 Avoid unverified previous projects', () => {
  const check = (feedback) => validReply({ ...team, feedback }, { intent: 'team' })
  assert.equal(check('نقش خودتان در آخرین پروژه را شرح دهید.'), false)
  assert.equal(check('سهم فردي را در پروژه‌ي قبلي توضیح دهید.'), false)
  assert.equal(check('نقش خود در همین مثال را بیان کنید.'), true)
})
