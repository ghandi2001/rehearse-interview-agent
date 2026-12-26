const model = 'gpt-5.4-mini'
const schema = {
  type: 'object',
  additionalProperties: false,
  properties: { follow_up: { type: 'string' }, feedback: { type: 'string' } },
  required: ['follow_up', 'feedback'],
}

const instructions = `برای تمرین مصاحبه، فقط یک سؤال کوتاه فارسی با یک «؟» در پایان و یک پیشنهاد تمرینی کوتاه به فارسی بده. پیشنهاد را با فعل امری محترمانه تمام کن. دربارهٔ سابقه، توانایی یا درستی پاسخ ادعا نکن. از امتیاز، استخدام، نام، عدد و مثال ساختگی پرهیز کن.
برای team از نقش فردی، action نتیجه، impact روش اندازه‌گیری، obstacle شیوهٔ حل مشکل، gap قدم یادگیری و vague مثال مشخص در صورت وجود بپرس. در پیشنهاد هم همان کلیدواژهٔ مربوط به نوع سؤال را به کار ببر. برای gap هرگز تجربه فرض نکن.
در تمرین فنی matched فقط نشانهٔ تطبیق واژه است. اولین عبارت با مقدار false را عیناً در سؤال بیاور و دربارهٔ مفهوم آن در زمینهٔ category بپرس. اگر هر دو true هستند، دربارهٔ کاربرد یا محدودیت یکی از دو مفهوم بپرس و نام آن را عیناً بیاور. پیشنهاد هم دربارهٔ همین مفهوم باشد. از متن لاتین فقط برای اصطلاح داده‌شده استفاده کن.`

export function configured(env = process.env) {
  return env.INTERVIEW_PROVIDER === 'openai' &&
    (env.INTERVIEW_MODEL ?? model) === model && !!env.INTERVIEW_OPENAI_API_KEY?.trim()
}

function limit(value, max) {
  const n = Number(value)
  return Number.isSafeInteger(n) && n > 0 && n <= max ? n : max
}

// Private transport. Call only with signals assembled from approved enums and the bundled bank.
export async function generate(signals, request = fetch, env = process.env) {
  if (!configured(env)) throw Error('disabled')
  const data = {
    model, store: false, instructions,
    input: JSON.stringify({ language: 'fa', ...signals, task: 'follow_up_and_feedback' }),
    reasoning: { effort: 'none' },
    max_output_tokens: limit(env.INTERVIEW_MAX_OUTPUT_TOKENS, 200),
    text: { format: { type: 'json_schema', name: 'practice', strict: true, schema } },
  }
  if (Buffer.byteLength(JSON.stringify(data)) > 4096) throw Error('size')
  const response = await request('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: 'Bearer ' + env.INTERVIEW_OPENAI_API_KEY,
    },
    redirect: 'error',
    body: JSON.stringify(data),
    signal: AbortSignal.timeout(limit(env.INTERVIEW_TIMEOUT_MS, 10000)),
  })
  if (!response.ok) throw Error('OpenAI HTTP ' + response.status)
  const { status, output, usage } = await response.json()
  const messages = output?.filter((item) => item.type === 'message')
  const part = messages?.[0]?.content?.[0]
  if (status !== 'completed' || messages?.length !== 1 || messages[0].content?.length !== 1 ||
      part?.type !== 'output_text' || typeof part.text !== 'string' || part.text.length > 1024)
    throw Error('invalid response')
  const input = usage?.input_tokens
  const tokens = usage?.output_tokens
  if (![input, tokens].every((n) => Number.isSafeInteger(n) && n > 0))
    throw Error('invalid usage')
  return {
    reply: JSON.parse(part.text),
    usage: { input, output: tokens, usd: (0.75 * input + 4.5 * tokens) / 1_000_000 },
  }
}
