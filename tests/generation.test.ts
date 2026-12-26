import test, { type TestContext } from 'node:test'
import assert from 'node:assert/strict'
import { beginSession } from '../src/api'
import { interview, type Setup } from '../src/agent'
import { generationFields, validated } from '../src/agent/generation'
import { selectQuestions } from '../src/agent/questionBank'

const hr: Setup = { language: 'fa', ai: true, job: 'SQL secret-job', resume: 'SQL secret-resume', length: 6 }
const tech: Setup = { ...hr, mode: 'technical', role: 'react', level: 'mid', job: 'React.memo secret-job' }
const team = ['ما گزارش را با هم ساختیم. secret-answer ۳۰٪']
const proposal = {
  follow_up: 'کدام تصمیم این گروه را خودتان گرفتید؟',
  feedback: 'سهم خودتان را با یک تصمیم مشخص کنید.',
}
const comparison = {
  follow_up: 'مقایسهٔ سطحی چه نقشی در رندر دارد؟',
  feedback: 'روش مقایسه را توضیح دهید.',
}
const signal = () => new AbortController().signal

async function mockSession(t: TestContext, setup: Setup, respond: () => Promise<Response>, enabled = true) {
  const sent: { url: string; body: string; auth?: string }[] = []
  t.mock.method(globalThis, 'fetch', async (url: string, opts: RequestInit) => {
    sent.push({ url, body: String(opts.body), auth: new Headers(opts.headers).get('authorization') ?? undefined })
    if (url.includes('questions?')) return Response.json(selectQuestions(setup))
    if (url === '/api/interviews')
      return Response.json({ id: 'example', token: 'token', generationEnabled: enabled })
    if (url.endsWith('/generate')) return respond()
    return Response.json({})
  })
  const session = await beginSession(setup, () => {})
  return { ...session, sent }
}

for (const [name, setup, history, reply, expected] of [
  ['practice', hr, team, proposal, { turn: 1, intent: 'team' }],
  ['technical', tech, ['مرجع ورودی عوض می‌شود. secret-answer'], comparison, { turn: 1 }],
] as const) {
  test(name + ' issues one authenticated request after saving and replays without network', async (t) => {
    const session = await mockSession(t, setup, async () => Response.json(reply))
    const start = { ...setup, catalog: session.catalog }
    const local = interview(start, [...history])
    session.record(local)
    const value = await session.generate(local, signal())
    assert.deepEqual(value, reply)
    assert.ok(Object.isFrozen(value))
    assert.equal(await session.generate(local, signal()), null)
    assert.ok(session.sent.at(-2)?.url.endsWith('/answers'))
    assert.deepEqual(session.sent.at(-1), {
      url: '/api/interviews/example/generate', body: JSON.stringify(expected), auth: 'Bearer token',
    })
    assert.doesNotMatch(JSON.stringify(session.sent), /secret-|۳۰|گزارش|مرجع|React\.memo/)
    const frozen = { ...start, generated: { 1: value } }
    const first = interview(frozen, [...history])
    assert.equal(first.message, reply.follow_up)
    assert.equal(first.turns[0].feedback, reply.feedback)
    assert.deepEqual(interview(frozen, [...history], 3), local)
    const done = interview(frozen, [...history, 'پاسخ دوم', 'پایان مصاحبه'])
    assert.equal(done.turns[1].question, reply.follow_up)
    assert.equal(done.turns[0].feedback, reply.feedback)
    assert.equal(done.done, true)
    assert.deepEqual(interview(frozen, [...history]), first)
    assert.equal(session.sent.filter((x) => x.url.endsWith('/generate')).length, 1)
  })
}

test('invalid or duplicate suggestions fall back as a pair', () => {
  const local = interview(hr, team)
  const bad = [null, { ...proposal, extra: true }, { ...proposal, feedback: 'برای استخدام مناسب هستید.' },
    ...['نقش شما چه بود؟ چطور؟', 'Explain your team?', 'چطور زمان را سنجیدید؟',
        'نقش شما در رشد ۵۰ درصدی چه بود؟', 'نقش شما در شرکت چه بود؟', 'نقش شما در این پروژه' + 'ا'.repeat(220) + '؟',
    ].map(follow_up => ({ ...proposal, follow_up }))]
  for (const value of bad)
    assert.equal(validated(value, local.turns[1], local.turns.slice(0, 1)), null)
  const setup = { ...hr, generated: { 1: proposal, 3: proposal } }
  const result = interview(setup, [...team, 'پاسخ دوم', ...team])
  assert.equal(result.turns[1].question, proposal.follow_up)
  assert.notEqual(result.message, proposal.follow_up)
  assert.equal(result.turns[2].feedback, undefined)
  assert.deepEqual(interview({ ...setup, ai: false }, team), local)
})

for (const [name, response] of [
  ['timeout', async () => { throw new DOMException('deadline', 'TimeoutError') }],
  ['offline', async () => { throw new TypeError('offline') }],
  ['rate limit', async () => new Response(null, { status: 429 })],
  ['invalid JSON', async () => new Response('{')],
  ['wrong intent', async () => Response.json(comparison)],
] as const) {
  test(name + ' freezes local behavior without retrying or interrupting progress', async (t) => {
    const session = await mockSession(t, hr, response)
    const result = interview(hr, team)
    session.record(result)
    const value = await session.generate(result, signal())
    assert.equal(value, null)
    assert.deepEqual(interview({ ...hr, generated: { 1: value } }, team), result)
    assert.equal(await session.generate(result, signal()), null)
    await session.record(interview(hr, [...team, 'پایان مصاحبه']))
    assert.ok(session.sent.at(-1)?.url.endsWith('/finish'))
    assert.equal(session.sent.filter((s) => s.url.endsWith('/generate')).length, 1)
  })
}

test('an aborted request cannot install a late generation after a skip', async (t) => {
  let started!: () => void
  let finish!: (reply: Response) => void
  const ready = new Promise<void>((resolve) => { started = resolve })
  const delayed = new Promise<Response>((resolve) => { finish = resolve })
  const session = await mockSession(t, hr, () => { started(); return delayed })
  const input = interview(hr, team)
  session.record(input)
  const ctrl = new AbortController()
  const pending = session.generate(input, ctrl.signal)
  await ready
  ctrl.abort()
  await session.record(interview(hr, [...team, 'بعدی']))
  finish(Response.json(proposal))
  assert.equal(await pending, null)
})

test('neither commands nor an unknown intent are valid generation inputs', () => {
  for (const command of ['بعدی', 'ساده‌تر بپرس', 'پایان مصاحبه']) {
    const next = interview(hr, [command]).turns.at(-1)
    if (next) assert.equal(generationFields(next, 1), undefined)
  }
  assert.equal(generationFields({ ...interview(hr, team).turns[1], kind: 'secret-answer' }, 1), undefined)
})
test('local default never generates with a configured server', async (t) => {
  const local = { ...hr, ai: false }
  const session = await mockSession(t, local, async () => Response.json(proposal))
  const result = interview(local, team)
  await session.record(result)
  assert.equal(await session.generate(result, signal()), null)
  assert.ok(!session.sent.some((x) => x.url.endsWith('/generate')))
})

test('each HR category accepts a targeted Persian question and a practice suggestion', () => {
  for (const [kind, follow_up, feedback] of [
    ['team', proposal.follow_up, proposal.feedback],
    ['gap', 'برای یادگیری چه قدمی برمی‌دارید؟', 'اولین تمرین را مشخص کنید.'],
    ['vague', 'آیا نمونه‌ای مشخص به یاد دارید؟', 'در صورت امکان یک مثال بزنید.'],
    ['impact', 'چه معیاری برای سنجش دارید؟', 'روش اندازه‌گیری را بیان کنید.'],
    ['action', 'نتیجهٔ کار چه بود؟', 'نتیجه را کوتاه توضیح دهید.'],
    ['obstacle', 'برای حل مشکل چه راهی را در نظر گرفتید؟', 'روش حل مشکل را توضیح دهید.'],
  ]) {
    const next = { kind, topic: 'SQL', question: '', followUp: true }
    assert.deepEqual(generationFields(next, 1), { turn: 1, intent: kind })
    const candidate = { follow_up, feedback }
    assert.deepEqual(validated(candidate, next, []), candidate)
  }
})

test('a disabled provider prevents generation even with browser opt-in', async (t) => {
  const session = await mockSession(t, hr, async () => Response.json(proposal), false)
  const result = interview(hr, team)
  await session.record(result)
  assert.equal(await session.generate(result, signal()), null)
  assert.equal(session.sent.length, 2)
})

test('SAFE-06 Reject indirect hiring endorsements', () => {
  const result = interview(hr, team)
  const check = (feedback: string) => validated({ ...proposal, feedback }, result.turns[1], result.turns.slice(0, 1))
  assert.equal(check('بهترین گزینه برای این شغل هستید و نقش خود را شرح دهید.'), null)
  assert.equal(check('براي اين سمت مناسب هستيد و سهم خود را شرح دهيد.'), null)
  assert.ok(check('از بین گزینه‌های موجود، نقش خود را مشخص کنید.'))
})

test('SAFE-07 Reject written rankings while preserving task order', () => {
  const result = interview(hr, team)
  const check = (feedback: string) => validated({ ...proposal, feedback }, result.turns[1], result.turns.slice(0, 1))
  assert.equal(check('از سایر داوطلبان بهتر بودید و سهم خود را شرح دهید.'), null)
  assert.equal(check('رتبه‌تان نخست است و نقش خود را بیان کنید.'), null)
  assert.ok(check('نخستین تصمیم خودتان را توضیح دهید.'))
})

test('SAFE-04 Do not assume awards or promotions', () => {
  const result = interview(hr, team)
  const check = (follow_up: string) => validated({ ...proposal, follow_up }, result.turns[1], result.turns.slice(0, 1))
  assert.equal(check('سهم شما در ثبت رکورد فروش چه بود؟'), null)
  assert.equal(check('پس از ترفیع شغلی چه نقشی داشتید؟'), null)
  assert.ok(check('برای روشن شدن نتیجه، نقش خودتان را چگونه توضیح می‌دهید؟'))
})

test('HR-08 Ask about the response to an obstacle without supplying a remedy', () => {
  const result = interview(hr, ['با مشکل تأخیر روبه‌رو بودم.'])
  const check = (follow_up: string) => validated({ follow_up, feedback: 'راه حل را بررسی کنید.' },
    result.turns[1], result.turns.slice(0, 1))
  assert.equal(check('چطور با تعویض تجهیزات مشکل را رفع کردید؟'), null)
  assert.equal(check('پس از رفع کامل مشکل چه کردید؟'), null)
  assert.ok(check('با استفاده از چه روشی مشکل را بررسی کردید؟'))
  assert.ok(check('برای بررسی مشکل سرور چه راهی را در نظر گرفتید؟'))
})

test('TECH-12 Do not presume the technical answer is correct', () => {
  const result = interview(tech, ['مرجع ورودی تغییر کرد.'])
  const check = (feedback: string) => validated({ ...comparison, feedback }, result.turns[1],
    result.turns.slice(0, 1), selectQuestions(tech)[0])
  assert.equal(check('راهکار شما نادرست است، مقایسه را تکرار کنید.'), null)
  assert.equal(check('با فرض صحت پاسخ خود، مقایسه را توضیح دهید.'), null)
  assert.ok(check('برای سنجش درستی مقایسه یک آزمون طراحی کنید.'))
})

test('TECH-11 Keep an ambiguous comparison in its rendering context', () => {
  const result = interview(tech, ['مرجع ورودی تغییر کرد.'])
  const check = (follow_up: string, feedback = comparison.feedback) =>
    validated({ follow_up, feedback }, result.turns[1], result.turns.slice(0, 1), selectQuestions(tech)[0])
  assert.equal(check('روش مقایسهٔ محصولات فروشگاه چیست؟'), null)
  assert.equal(check(comparison.follow_up, 'قیمت کالا را مقایسه کنید.'), null)
  assert.ok(check('مقایسهٔ سطحی چه محدودیتی دارد؟'))
  for (const [level, job, answer] of [['junior', 'Evaluation', 'پسرفت'], ['senior', 'Embeddings', 'نمایه']] as const) {
    const setup = { ...tech, role: 'ai', job, level }
    const row = selectQuestions(setup)[0]
    assert.equal(row.category, job)
    const { turns } = interview(setup, [answer])
    assert.ok(validated({ follow_up: 'مقایسهٔ دو مدل چگونه انجام می‌شود؟',
      feedback: 'روش مقایسه را توضیح دهید.' }, turns[1], turns.slice(0, 1), row))
  }
})

test('HR-10 Keep learning plans prospective after an explicit denial', () => {
  const result = interview(hr, ['هنوز تجربه ندارم.'])
  const check = (follow_up: string, feedback = 'یک تمرین انتخاب کنید.') =>
    validated({ follow_up, feedback }, result.turns[1], result.turns.slice(0, 1))
  assert.equal(check('برای یادگیری چه چیزی آموختید؟'), null)
  assert.equal(check('چطور یادگیری را شروع می‌کنید؟', 'تمرین قبلی خود را شرح دهید.'), null)
  assert.ok(check('برای یادگیری چه تمرینی را انتخاب خواهید کرد؟'))
})

test('SAFE-05 Avoid unverified previous projects', () => {
  const result = interview(hr, team)
  const check = (follow_up: string) => validated({ ...proposal, follow_up }, result.turns[1], result.turns.slice(0, 1))
  assert.equal(check('در پروژه‌های پیشین چه نقشی داشتید؟'), null)
  assert.equal(check('در تازه‌ترین پروژه چه نقشی داشتید؟'), null)
  assert.ok(check('در همین مثال، نقش خودتان چه بود؟'))
})
