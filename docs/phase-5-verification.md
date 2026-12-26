# Phase 5 verification

Verified on 2026-12-26 with Node 24.24.0, PostgreSQL 17, Qdrant 1.15.5 and an existing local BGE-M3 installation (digest prefix `790764642607`). The worker processed only the curated question and skill bank. No model download or paid call was made.

## Results

| Live check | Attempt time | Time observed by the smoke command | Questions written | Skills written | Skipped | Batches |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Manual local index | 41 ms | — | 0 | 0 | 716 | 0 |
| Worker after rebuild | 72 ms | 2,580 ms | 0 | 0 | 716 | 0 |
| Repeat worker job | 30 ms | 5,103 ms | 0 | 0 | 716 | 0 |
| Queued across service restarts | 45 ms | — | 0 | 0 | 716 | 0 |

The database measures each attempt from claim to completion. Observed time includes waiting for the five-second worker poll and the CLI's 250 ms status checks. An earlier pair of warm worker attempts took 26 and 27 ms. These checks measured incremental scans of an up-to-date bank. The live collections retained 500 question points, 216 skill points and 19 coaching points.

## Recovery and safety

- Two live submissions before worker startup returned the same ID. Twenty concurrent submissions in an isolated schema produced one active job. Competing workers and a manual command could not acquire a held lock.
- An isolated fixture wrote 716 synthetic vectors in 23 batches. Terminating the test writer's database connection during batch two left 32 completed points. A new connection recovered the job and wrote the remaining 684 points in 22 batches. A separate shutdown test stopped before the pending write.
- In a temporary queue schema, a deliberately abandoned claim entered `retry_wait` and completed on attempt two after 10,098 ms including backoff. The recovered attempt used the installed model revision, took 73 ms and skipped all 716 points.
- A worker with an unreachable PostgreSQL host reported only `database_unavailable` and a 5,000 ms retry interval. Simulated failures verified the 30-second reconnect cap, three-attempt limit, 10/30-second job delays and recovery after reconnection.
- A missing model fixture contacted only the model list endpoint. Model unavailability, a changed digest, invalid vectors, incompatible collections and cloud configuration were tested without changing the live installation. Retrieval fixtures preserved keyword fallback on partial, mixed, stale or unavailable vectors.
- A queued job and an anonymous synthetic turn survived PostgreSQL, backend and worker restarts. The session holder received HTTP 200 and a request without a token received 404. The first restart probe reused a closed socket. Repeating with fresh HTTP connections passed.
- Only the app published a host port on loopback. The running worker had neither cloud key. No API for job submission was added.

PostgreSQL and Qdrant do not share a transaction. A write already in flight during a disconnect may complete before progress is saved. Recovery checks stable point IDs, fingerprints and model revisions again. Counts describe the latest attempt. Avoid changing model weights during a run.

## Regression checks

- 50 frontend and 45 backend tests passed. Both Compose configurations, startup, repeated migrations and imports, and app smoke tests passed. The seed retained 20 roles, 500 questions and 216 skills. Live retrieval returned semantic scores.
- The current interviewer passed 40/40 original and 29/29 Persian cases. All three technical checks passed 26/26. Regenerating the six evaluation files produced no diff.
- The standalone Vite build passed with the existing large-chunk warning. macOS rejected the bundled application's Node runtime when loading a native module, so the final run used standalone Node 24. In the browser, standalone practice progressed without database or coaching features. The Docker app used Persian RTL and a dark background. A user-research hint addressed design feedback and cleared when the next question appeared.
- No required check was skipped. A cold rebuild of the live vector bank, the model-pulling setup script, paid provider calls and retrieval report regeneration were intentionally excluded. Synthetic evaluation jobs remain deferred.

## Reproduce

Use standalone Node 24. The local model must already be installed. The last command submits two live local jobs, so run it when the queue is idle.

```sh
npm ci
npm test
npm run eval
git diff --exit-code -- eval
npm run build
docker compose config -q
docker compose --profile worker config -q
docker compose up -d --build --wait
docker compose up -d --wait ollama worker
docker compose exec -T backend npm run migrate
docker compose exec -T backend npm run seed
docker compose exec -T backend npm test
docker compose exec -T app node server/smoke.mjs
docker compose run --rm embeddings node src/indexQuestions.mjs --dry-run
docker compose run --rm embeddings
docker compose exec -T backend node src/workerSmoke.mjs
```

For the UI check, use the built-in sample in both `npm run preview` and the Docker app. Keep follow-ups local. In Docker request **دریافت راهنما**, then choose **رد کردن سؤال** and confirm the previous guidance disappears.
