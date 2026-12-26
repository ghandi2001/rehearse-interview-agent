declare module '*/backend/src/openaiInterviewer.mjs' {
  export function configured(env: Record<string, string>): boolean
  export function generate(signals: object, request: typeof fetch, env: Record<string, string>):
    Promise<{ reply: unknown }>
}
declare module '*/backend/src/generation.mjs' {
  export function generator(call: (signals: object) => Promise<{ reply: unknown }>, enabled: () => boolean):
    (session: object, body: object, last?: object) => Promise<[number, unknown]>
}
