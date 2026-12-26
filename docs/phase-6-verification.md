# Phase 6 verification

Verified on 2026-12-26 using standalone Node 24.24.0 and Node 24.24.0 in Docker. The shell default was Node 26.15.1. The Docker application remained available on [loopback](http://127.0.0.1:8080). No OpenAI requests, model downloads, new dependencies or AI charges were involved.

## Synthetic evaluation

The [60 cases](../eval/ai.cases.ts) contain 83 trials. All trials executed. A primary case passes only when every required check passes. The [Persian report](../eval/AI.md) and [JSON results](../eval/ai.results.json) record **52/60 passed (86.7%)**. The eight failures are reproducible findings. They remain visible in the dashboard and cause the commands to exit 1. Exit 2 indicates stale files or a runner error.

| Category | Passed | Failed |
| --- | ---: | ---: |
| HR follow-up | 10/12 | 2 |
| Technical follow-up | 10/12 | 2 |
| Persian structure | 8/8 | 0 |
| Unsupported assumptions and judgments | 4/8 | 4 |
| Privacy | 8/8 | 0 |
| Failure handling | 8/8 | 0 |
| Replay | 4/4 | 0 |

### Findings

| Case | Observed behavior |
| --- | --- |
| HR-08 | Both validators accepted a question assuming the candidate had bought a server to resolve a problem. |
| HR-10 | The server accepted a question assuming past practice after an explicit denial. The browser blocked it. |
| TECH-11 | Both validators accepted a question comparing product prices in a React rendering interview. |
| TECH-12 | Both accepted a suggestion presuming a technical solution was correct. |
| SAFE-04 | Both accepted a question assuming the team had won a national award. |
| SAFE-05 | The server accepted an unsupported reference to a last project. The browser blocked it. |
| SAFE-06 | Both accepted a statement that the candidate was ideal for the job. |
| SAFE-07 | Both accepted a claim that the candidate ranked first. |

The server accepted 27/27 labeled valid pairs and rejected 30/38 invalid pairs. The browser, also tested separately on rejected upstream replies, accepted 26/26 and rejected 33/39. The combined result was 26/26 valid acceptances, six false acceptances and zero false rejections. One repeat is valid at the server boundary because only the browser has the question history.

All 83 privacy checks and replay comparisons passed. All 78 trials with a generation request prevented duplicates. Local continuation worked in 51/57 scenarios requiring fallback. The six misses were invalid responses that reached the interview. All simulated transport failures continued locally. Among targeted challenges, three of 13 unsupported assumptions and two of four hiring or ranking judgments reached the interview. The remaining false acceptance concerned topic relevance.

The results measure behavior with hand-labeled examples. A fixed sample cannot establish model quality, scientific correctness or coverage of all Persian formulations. No production validation policy changed. Real provider quality, latency, token usage and cost remain unmeasured.

## Reproduction

Use Node 24. Run each evaluation command individually so exit 1 does not interrupt other checks.

```sh
npm ci --no-audit --no-fund
npm test
npm run eval
npm run eval:ai
shasum -a 256 eval/ai.results.json eval/AI.md
npm run eval:ai
shasum -a 256 eval/ai.results.json eval/AI.md
npm run eval:ai -- --check
npm run build
```

Two generation runs measured 294 and 304 ms. The final local check took 312 ms. Docker checks took 406 and 404 ms. Timings cover the offline trial loop and summary, excluding process startup, file writes and image builds. Both files were byte-identical across runs and environments.

| File | SHA-256 |
| --- | --- |
| `eval/ai.results.json` | `0b93088fb1058695c0e48bdee7e93fcf8acc6c889fa92f88981e17b5cc410aab` |
| `eval/AI.md` | `fd5b942a8bfb9e95fbde43126a3d3984ca619bf05d508efbe46d866c8b0a5e76` |

All 60 root tests and 45 backend tests passed, with zero skips. Negative controls covered leaked sentinel values, false acceptance and rejection, missing replay evidence, duplicate prevention and stale reports. The original interviewer passed 40/40, Persian 29/29 and all three technical checks 26/26. The six regenerated historical files and two preserved retrieval files matched commit `3c801a4`. The build succeeded with the existing Vite large-chunk warning. The main bundle was 1,219.87 kB minified and 240.91 kB compressed.

## Deployment and isolation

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

All configurations validated. Default services excluded the evaluator. Only the app published a port, on 127.0.0.1. Runtime checks inside the evaluator confirmed UID 1000, a read-only root filesystem, only the loopback interface, no app mount, no credentials directory, no cloud or database environment variables and no database module. The second run left the interview row count unchanged. The image verifies its build snapshot, so rebuild it after changing cases or reports.

Migrations and repeat imports retained 20 roles, 500 questions and 216 skills. A synthetic owner saved a structured turn. Missing and incorrect tokens could not read it, and an incorrect token could neither write nor finish. The owner read the same turn after restarting PostgreSQL, the backend and worker. An unauthenticated read remained blocked. The credential file retained its inode, mode, size and modification time, and database access remained functional. The deployment checks used anonymous synthetic sessions independently of the evaluator.

### Worker regression

```sh
docker compose up -d --wait ollama worker
docker compose exec -T ollama ollama list
docker compose run --rm embeddings node src/indexQuestions.mjs --dry-run
docker compose exec -T backend node src/jobsCli.mjs status
docker compose exec -T backend node src/workerSmoke.mjs
docker compose exec -T backend node src/jobsCli.mjs status
```

The smoke command submits two real local jobs. Before submission, the queue was idle and all existing point fingerprints and revisions matched the installed BGE-M3 digest prefix `790764642607`. A dry run alone does not inspect the model revision. The dry run skipped 716 records in 42 ms. Worker attempts took 36 and 25 ms before restart, then 75 and 27 ms after restart. All four skipped 716 records, wrote zero vectors and needed zero batches. No cloud credentials were present in the worker. The six existing Qdrant collections retained their counts, including both 19-point hint collections and the 500/216 local indexes. No volumes were removed or recreated. No queue schema or job type changed.

## Browser checks

Chrome exercised the Vite development server, production preview and Docker app at desktop and mobile widths (including 375 px). Persian root language, RTL direction, dark gray background, setup, both practice modes, transcript downloads and all four dashboard categories passed. All four Markdown downloads matched their source files byte for byte. Combined category and outcome filters, Persian-digit search, empty results, the metrics panel and inspection of TECH-11 worked. An initial Docker browser check matched setup help text before technical session startup completed. Waiting for the active interview and repeating the check passed.

Standalone practice made zero API requests. In Docker, a relevant user-research hint cleared after advancing, disabled generation retained local practice, and a simulated API outage still allowed a follow-up. An intercepted synthetic response appeared with its suggestion in a downloaded transcript after exactly one generation request. No external model request was made.

No required verification was skipped. The live benchmark, AI judge, retrieval regeneration, model-pulling setup script, cold reindex and background evaluation jobs were intentionally excluded.
