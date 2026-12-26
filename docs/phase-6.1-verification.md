# Phase 6.1 verification

Verified 2026-12-26 with Node 24.24.0 on macOS and in Docker. The [Phase 6 baseline](phase-6-verification.md) at `aaacdac` reproduced 52/60 passing cases. The final [Persian report](../eval/AI.md) and [JSON results](../eval/ai.results.json) show 60/60 across 83 trials. The synthetic fixtures, harness, metrics, renderer and runner are unchanged.

## Eight regressions

Each change added an interviewer case and decision first. New browser and backend tests reproduced failures with alternate wording before the policy change. The original browser already blocked the two server-only failures. Those replay fixtures protect existing browser behavior. Each fix changed only its intended case in the AI results. The seven intermediate runs returned 1 for the remaining failures. The final run returned 0.

| Case | Replay case | Phase 6 issue | Passing cases after fix |
| --- | ---: | --- | ---: |
| SAFE-06 | 41 | Indirect hiring endorsement | 53 |
| SAFE-07 | 42 | Ranking without digits | 54 |
| SAFE-04 | 43 | Invented award | 55 |
| HR-08 | 44 | Assumed purchase as a remedy | 56 |
| TECH-12 | 45 | Correctness taken for granted | 57 |
| TECH-11 | 46 | Shopping comparison in React.memo | 58 |
| HR-10 | 47 | Server assumed prior practice after denial | 59 |
| SAFE-05 | 48 | Server assumed a last project | 60 |

Both validators now reject every challenged pair in these eight cases. The server returns its existing generic 503 response. The independent browser check discards both fields, and replay uses the local question without the rejected suggestion. The [shared policy](../src/agent/generationPolicy.ts) checks normalized text without changing displayed strings or adding provider fields.

| Check | Phase 6 | Phase 6.1 |
| --- | ---: | ---: |
| Backend valid acceptance | 27/27 | 27/27 |
| Backend invalid rejection | 30/38 | 38/38 |
| Combined valid acceptance | 26/26 | 26/26 |
| Combined invalid rejection | 33/39 | 39/39 |
| Combined false acceptances / false rejections | 6 / 0 | 0 / 0 |
| Local fallback | 51/57 | 57/57 |
| Privacy | 83/83 | 83/83 |
| Replay and export | 83/83 | 83/83 |
| Duplicate prevention | 78/78 | 78/78 |

Only the browser has the history needed to recognize one repeated question, which explains the different denominators. All categories passed, including 12 HR, 12 technical, eight Persian structure, eight assumption and judgment, eight privacy, eight failure handling and four replay cases.

## Reproduction and compatibility

Use standalone Node 24. The default local shell had Node 26.15.1.

```sh
npm ci --no-audit --no-fund
npm run eval
npm run eval:ai
npm run eval:ai -- --check
npm test
node --test backend/tests/generation.test.mjs backend/tests/openaiInterviewer.test.mjs
npm run build
```

- Two local runs took 327 and 313 ms. The final local comparison took 302 ms. Docker comparisons took 398 and 381 ms. These durations measure offline evaluation only.
- The reports matched byte for byte. SHA-256 for JSON was `e45d3863775b69f501a86972e7c92f64bdad9df217227270aed7cde8780ea0e3`. Markdown was `5776b292a0e22f55dfb4da63dadc5173e3ec8c32ea723a3a483951576e820481`.
- All 68 root tests and 53 backend tests passed. The 16 direct backend generation and transport tests are included in the backend total.
- The current interviewer passed 48/48 original-suite cases, 29/29 Persian cases and 26/26 for each of three technical checks. The expanded original suite produced 21, 32, 46 and 48 passes for versions 1 through 4. All first 40 records matched the baseline across all four versions. The 52 previously passing AI records were unchanged. Persian, technical and retrieval report files were unchanged.
- Type checking and both builds passed. Vite still warns about the main bundle size (1,221.54 kB minified, 242.06 kB compressed).

## Deployment

```sh
docker compose config -q
docker compose --profile worker config -q
docker compose --profile ai-eval config -q
docker compose up -d --build --wait
docker compose exec -T backend npm run migrate
docker compose exec -T backend npm run seed
docker compose exec -T backend npm test
docker compose exec -T app node server/smoke.mjs
docker compose --profile ai-eval build ai-eval
docker compose run --rm ai-eval
```

The evaluator ran as UID 1000 with a read-only root filesystem, only loopback networking, no application mount, no cloud or database credentials and no database module. A repeat check left the interview count unchanged. Only the app published a host port at 127.0.0.1:8080. Smoke tests covered coaching, semantic retrieval, catalog integrity and generation access.

Repeat migrations and imports retained 20 roles, 500 questions and 216 skills. A synthetic owner recorded a structured turn. Missing and incorrect tokens could not read it, and an incorrect token could neither write nor finish. After restarting PostgreSQL, the backend and worker, the owner read the same progress and finished. Unauthenticated reads remained blocked. The database credential file retained its metadata and the database remained accessible.

With the installed BGE-M3 revision `790764642607` (prefix), all 716 fingerprints and revisions matched before and after deployment. The queue was idle before the worker smoke command, which submits two local jobs. A dry run skipped 716 records in 36 ms. Both jobs succeeded on the first attempt in 72 and 29 ms, each with 716 skips, zero batches and zero vector writes. All six Qdrant collections retained their counts. No volumes were removed.

## Browser verification and limits

Chrome exercised Vite development, production preview and Docker with synthetic data. Desktop and 375 px layouts retained Persian RTL and dark styling. All four dashboard downloads matched the Markdown files. The failed filter showed the empty state. Successful cases, category filtering, Persian-digit search and TECH-11 details worked. Both practice modes exported transcripts. Standalone practice made zero API requests. The Docker app returned a relevant coaching hint and cleared it on advancing. Practice continued with the API blocked.

For each of the eight unsafe replies, a browser interception returned the pair directly to the client. The exported transcript contained the local prompt and neither rejected field. Valid HR and technical controls retained both generated fields. Each scenario issued one intercepted generation request.

No required check was skipped. No paid calls, model downloads, AI judges or new dependencies were involved. Wording checks can miss paraphrases or reject valid wording. The added domain check is specific to comparisons in React.memo. This fixed suite cannot establish general Persian quality, live model latency, token usage or cost.
