import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('AI verification is opt-in, networkless and independent of other services', () => {
  const compose = readFileSync('compose.yaml', 'utf8')
  const service = compose.match(/^  ai-eval:\n((?:    .*\n)+)/m)?.[1]
  assert.ok(service)
  for (const setting of ['profiles: ["ai-eval"]', 'network_mode: none', 'read_only: true',
    'restart: "no"', 'dockerfile: eval/Dockerfile', '- ALL', '- no-new-privileges:true'])
    assert.ok(service.includes(setting), setting)
  assert.doesNotMatch(service, /ports:|volumes:|depends_on:|env_file:|environment:|secrets:|privileged:|networks:/)
  assert.equal(compose.match(/ai-eval/g)?.length, 2)
})

test('AI image uses the locked Node 24 workflow and cannot launch the backend or write reports', () => {
  const image = readFileSync('eval/Dockerfile', 'utf8')
  assert.match(image, /^FROM node:24-alpine/m)
  assert.match(image, /RUN npm ci /)
  assert.match(image, /USER node\nCMD \["node", "--import", "tsx", "eval\/ai.run.ts", "--check"\]/)
  assert.match(image, /eval\/ai.results.json eval\/AI.md/)
  assert.doesNotMatch(image, /COPY \. |\.env|API_KEY|database\.mjs|worker\.mjs|EXPOSE|VOLUME/)
})
