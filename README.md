[🇬🇧 English](README.md) | [🇮🇷 فارسی](README.fa.md)

# Rehearse | Job interview practice in Persian

Rehearse helps you practice talking about your experience in Persian. Give it a job description and your résumé, and it asks one question at a time. Your answers guide the follow-ups. For technical practice, you can start with just a role and experience level.

At the end, download the transcript and practice notes. Rehearse never scores candidates or makes hiring decisions.

![Interview setup with the built-in Persian example](docs/practice.png)

## Run the full app with Docker Compose

Run these commands from the project root to start the app and its database. The first run may take a few minutes while Docker downloads the images.

```sh
docker compose config -q
docker compose up -d --build --wait
docker compose ps
```

[Open Rehearse](http://127.0.0.1:8080). At the start of a technical interview, the browser sends the role and experience level to the local server to select a set of questions. That set stays fixed for the session. The browser ranks questions and prepares a local follow-up, even when optional generation is enabled. If it recognizes skills, it also requests similarity scores from the local retrieval API.

| Service | Purpose | Access or storage |
| --- | --- | --- |
| `app` | Serves the Persian interface, proxies API requests, and retrieves hints for work experience questions | Only port 8080 on the loopback interface is published by default |
| `backend` | Runs the API, database migrations, and imports using Node.js 24 and `pg` | Private Compose network |
| `postgres` | Stores the question bank and session progress in PostgreSQL 17 | `postgres_data` |
| `qdrant` | Stores the coaching index and optional technical question and skill indexes | `coaching` |
| `ollama` | Hosts BGE-M3 during local indexing | Profile `local-model`, private network, `ollama_models` volume |
| `embeddings` | Builds the local index using the backend image | Profile `index`, no API key |
| `worker` | Processes explicitly queued local indexing jobs | Profile `worker`, private network, no cloud keys |
| `embeddings-openai` | Optional paid indexing job | Profile `openai-index`, outbound OpenAI API access |

On first startup, the database service generates a random password by default and stores it in the separate `postgres_credentials` volume. The backend mounts that volume read-only.

See [.env.example](.env.example) for optional settings. To change the port, set `REHEARSE_PORT` in `.env`. The database uses `POSTGRES_PASSWORD` only during initialization. Keep credentials out of Git. To stop the services, run `docker compose down` and keep the data and credentials volumes together.

### Question bank and validation

On startup, the backend runs [migrations](backend/src/migrate.mjs) in version order inside transactions. Add a new migration for each schema change. Editing a migration that has already run prevents startup.

The [seed importer](backend/src/seed.mjs) updates known records to match the data in the image on each startup. It can overwrite manual database edits. To make a lasting change, edit the files in `src/data/` and rebuild the image.

The [database schema](backend/migrations/001_initial.sql) holds 20 roles, 500 questions, 216 skill labels, links between questions and skills, and source records. The importer skips raw downloads in `tmp/`. The backend stores technical evaluation summaries in `evaluation_runs`, keyed by report content.

Run the following commands to repeat the migrations and import, run the tests, and check question counts. Backend tests use temporary schemas isolated from the main tables.

```sh
docker compose exec -T backend npm run migrate
docker compose exec -T backend npm run seed
docker compose exec -T backend npm test
docker compose exec -T app node server/smoke.mjs
docker compose exec -T postgres psql -U rehearse -d rehearse -c "SELECT role, level, count(*) FROM questions GROUP BY role, level ORDER BY role, level"
```

### API endpoints

All endpoints use the app's port. Try the [role list](http://127.0.0.1:8080/api/roles) or [mid-level React questions about React.memo](http://127.0.0.1:8080/api/questions?role=react&level=mid&skill=React.memo).

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Check database readiness |
| GET | `/api/roles` and `/api/skills` | List roles and skills |
| GET | `/api/questions` and `/api/questions/{id}` | Filter questions by role, level, and skill or retrieve one question |
| POST | `/api/retrieval` | Return scores for an eligible question set or signal keyword fallback |
| POST | `/api/interviews` | Create a session and receive its ID and private token |
| POST | `/api/interviews/{id}/answers` | Record turn status and keyword matches |
| POST | `/api/interviews/{id}/generate` | Request a Persian follow-up and suggestion for the latest eligible turn |
| POST | `/api/interviews/{id}/finish` | Mark the session as finished |
| GET | `/api/interviews/{id}` | Review recorded turns |

### Privacy and offline practice

To read or update a session, send its token in the `Authorization` header using the `Bearer` prefix. The server stores only a hash of the token. The browser keeps the latest session ID and token in the current tab's `sessionStorage`.

After a reload, the setup screen shows the last session summary. Closing the tab or starting another session can remove access to that summary. The structured records remain in the database with no automatic expiration. Rehearse has no user accounts, and you cannot resume the conversation after reloading.

- **In the browser** — The job description, résumé, uploaded files, and answer text stay on your device.
- **During retrieval** — Only the role, level and up to 12 numeric skill IDs with weights reach the local search endpoint. These can reveal topics and their source. The service does not save these queries. The browser never sends interview text to OpenAI.
- **In the database** — Rehearse records the interview type, length, timestamps, and turn status. Technical sessions also include the role, level, question ID, and two keyword-match flags. Each main question and follow-up gets a separate turn. Asking for clarification uses no extra turn.
- **During an outage** — You can keep practicing with data already on your device. Unsaved changes from that session will not sync later. Start a new session when the service returns to record progress again.

### Optional OpenAI generation

Generation defaults to `INTERVIEW_PROVIDER=disabled`. Keep `EMBEDDING_PROVIDER=ollama`. To enable paid generation, supply a private `INTERVIEW_OPENAI_API_KEY` to the backend through the environment or the ignored `.env`, set `INTERVIEW_PROVIDER=openai` and run `docker compose up -d --build --wait`. Never put the key in a Vite variable. The separate embedding key cannot activate generation. Use the same command after disabling it.

For an authenticated, saved opening the browser sends only `{"turn":1,"intent":"team"}` for practice or `{"turn":1}` for technical mode. GPT-5.4 mini receives fixed instructions, a schema, language, mode and task plus one of six practice intents (team, action, impact, obstacle, gap, vague) or the role, level, curated category, two concept labels and two match flags. No session identifiers, documents, answer text or transcript go to OpenAI. Signals can reveal topics and answer patterns. We use `store: false`. [OpenAI data controls](https://developers.openai.com/api/docs/guides/your-data) describe abuse monitoring retention, normally up to 30 days.

The backend caps output at 200 tokens and waits up to 10 seconds. It issues no automatic retries. Duplicate protection covers the last 4,096 sessions in process memory and resets on restart. Four requests per normal interview cost about $0.0066 with 1,000 input and 200 output tokens each at [published rates](https://developers.openai.com/api/docs/models/gpt-5.4-mini). Actual charges depend on usage.

In the Docker setup screen choose **OpenAI** under **پیگیری با هوش مصنوعی** before starting. **محلی** is the default. Openings, clarification, skipping and stopping always run locally. Choose **ادامه با سؤال محلی** during a wait to ignore the pending result. Requests already sent may still incur charges. A timeout, invalid reply or unavailable service keeps the local question. Each accepted question and suggestion stays in page memory for replay and export. A new practice run clears them.

Suggestions refer to the opening answer. The model sees only the signals above and cannot verify technical correctness or personal experience. The browser checks wording and concept relevance, but those checks are heuristic. The final report keeps the local technical review of both answers.

**Phase 4 verification.** Synthetic HR and technical sessions passed request checks, replay and export with mocked generation. Both live API probes returned HTTP 429 (exhausted credits). No usage was returned. Successful model latency, cost and Persian output quality remain unmeasured.

## Run locally without a database

Install Node.js 24 and npm, then run these commands from the project root.

```sh
npm ci
npm run dev
```

[Open the practice screen](http://localhost:5173). If that port is busy, use the URL printed in your terminal. This mode requires no API key, model download, or database. To preview a production build, run `npm run build` followed by `npm run preview`.

### Practice discussing your work experience

The interface is in Persian. The instructions below pair the on-screen labels with their English meanings.

1. Select **استفاده از نمونه** (Use example) or enter your job description and résumé. For each input, you can upload a TXT or text-based PDF file up to 10 MB and 50,000 characters. Extract the text from scanned documents first. Check the reading order of multi-column files.
2. Choose 4, 6, or 8 questions and select **شروع مصاحبه** (Start interview). Follow-ups and skipped questions each count as one turn.
3. Select **ثبت پاسخ** (Submit answer) or press `Ctrl+Enter` or `Cmd+Enter`. Type `ساده‌تر بپرس` (Ask more simply) to rephrase a question without using a turn. To skip, type `بعدی` (Next) or select **رد کردن سؤال** (Skip question). Select **پایان مصاحبه** (End interview) to stop. To include your final answer, select **ثبت پاسخ و پایان** (Submit answer and finish).
4. Select **دانلود گزارش** (Download report). The transcript lives only in page memory. Switching to the evaluations screen keeps your session open. Reloading clears the transcript.

## Technical interviews

1. Select **مصاحبهٔ فنی** (Technical interview). Choose from [20 roles](src/data/roles.json) and three experience levels. Choosing a role manually lets you start without a résumé or job description. Automatic selection checks the job title and skills in the job description first, then the résumé. You can override the suggested role.
2. Try **توسعه‌دهنده ری‌اکت** (React developer) at **میان‌رده** (Mid-level). Enter `React.memo` in the job description. Answer with `مرجع ورودی تغییر می‌کند` (The input reference changes). The next question asks about shallow comparison. Mention both concepts and the interviewer asks about the cost of the comparison.
3. Select **دریافت راهنما** (Get a hint) for offline help. The final report lists terms recognized in your initial and follow-up answers, concepts to review, a sample answer, and the source of each question. **تمرین دوباره** (Practice again) continues through the list and returns to the beginning once you have seen every question at that level.

### Where the questions come from

The [question bank](src/data/questions.json) contains 500 questions in Persian and English. Each role has 8 junior, 9 mid-level, and 8 senior questions. The interface and follow-ups are in Persian. The collection does not measure how frequently employers ask these questions.

| Source | Questions | How the material was used |
| --- | --- | --- |
| [InterviewForge by Davichick](https://huggingface.co/datasets/Davichick/InterviewForge_GenDS) | 77 | Rewritten synthetic scenarios from 20,444 MIT-licensed records |
| [Land the Lab](https://huggingface.co/datasets/landthelab/ai-lab-interview-questions) | 46 | Adapted titles from 2,322 records under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The original frequency labels were preserved for 37 high and 9 very high entries. |
| Original questions | 377 | Written to cover gaps in topics and experience levels |

The [source records](src/data/sources.json) document each dataset's pinned revision, filename, license, and adaptations. To trace a question, open the file at that revision and count from the first record after the header as row 1 until you reach `source.row`. The `reported_frequency` field refers to the original report for that company. A null value means the frequency is unknown. Rehearse assigns levels and provides practice answers, hints, and follow-ups. These materials do not represent official company answers.

[Question selection](src/agent/questionBank.ts) filters by role and level, then prioritizes skill matches in the job description, followed by résumé matches and finally reported frequency. [Answer feedback](src/agent/technicalFeedback.ts) matches phrases and selected synonyms. It can miss negation or valid paraphrases and may count a repeated term even when the answer shows little understanding. By default interviews run without OpenAI.

### Local embeddings with Ollama

Local retrieval is the default. Ordinary Compose startup leaves Ollama and indexing off. Without vectors, the app uses keyword matching. Model weights are separate from the source and submission ZIP.

**Run this only when ready to download the model.** You need Docker Compose, Node.js 24 and the project's npm dependencies. For a fresh checkout, use `npm ci` first. If you changed the port in `.env`, export the same `REHEARSE_PORT` in your shell for the evaluation runner.

```bash
bash scripts/setup-embeddings.sh
```

The [setup script](scripts/setup-embeddings.sh) selects Ollama for this run, builds and waits for the current app, backend and model service, pulls `bge-m3`, indexes the curated bank, then runs the retrieval benchmark. The first run may download container images, build dependencies and model files. It stops at the first failure. The local job never receives an OpenAI key. During interviews the backend reads saved vectors directly from Qdrant, so you can stop Ollama after indexing with `docker compose stop ollama`.

The model is stored in `ollama_models`. The [indexer](backend/src/indexQuestions.mjs) writes 500 bilingual questions and 216 skill labels to `rehearse_questions_bge_m3_v1` and `rehearse_skills_bge_m3_v1` using 1,024 dimensions and cosine distance. Existing OpenAI and coaching collections stay intact. The indexer skips unchanged records, checks the installed model digest and regenerates vectors after a model update. Retrieval falls back to keyword matching for missing, stale or mixed vectors.

After building the current backend, you can inspect pending content changes without a model or vector writes.

```sh
docker compose run --rm embeddings node src/indexQuestions.mjs --dry-run
```

This dry run skips the model revision check. To resume an interrupted local index with the model already installed and running, use `docker compose run --rm embeddings`. A missing model stops the job and leaves existing data intact. Rebuild the app and backend together after editing the question bank.

Manual local writes require PostgreSQL to be running. The manual command and worker share a PostgreSQL session lock. If another writer is active, the manual command exits before generating embeddings. Retry when it finishes. A dry run skips both the lock and the model. Each batch checks ownership before writing. After an interruption, rerun with the same model to skip completed points. Counts distinguish question and skill writes, skipped records and acknowledged batches.

### Background indexing queue

The optional worker polls PostgreSQL every five seconds. It shares the backend image and uses only the installed Ollama model. It cannot pull models or start paid jobs. Only a Compose operator can enqueue work. Startup processes outstanding jobs and never creates one. Rebuild the backend and recreate the worker together after a bank change.

```sh
docker compose up -d --build --wait
docker compose up -d --wait ollama worker
docker compose exec -T backend node src/jobsCli.mjs enqueue
docker compose exec -T backend node src/jobsCli.mjs status
```

PostgreSQL stores one active job per kind. Duplicate submissions return the active ID. The latest 20 jobs show `queued`, `running`, `retry_wait`, `succeeded` or `failed`. Duration in milliseconds and counts refer to the latest attempt. Interrupted and transient failures wait 10 then 30 seconds, with three attempts total. A terminal job permits a fresh submission. The queue holds no interview data, job arguments or raw errors.

Use `docker compose logs --tail=20 worker` for state changes and error codes. For `model_missing`, check `docker compose exec -T ollama ollama list`. For `model_unavailable` or `index_unavailable`, check Ollama or Qdrant with `docker compose ps`. For `database_unavailable`, the worker reconnects after 5 to 30 seconds. A missing model, changed digest, invalid batch or incompatible collection ends that job. Resolve the cause before submitting again. Never delete a collection as a recovery step.

Stop polling with `docker compose stop worker`. On restart the worker recovers an abandoned job only after acquiring the shared lock. Keyword ranking remains available during partial updates. Personal reports stay in the browser. Evaluation jobs are deferred.

The [verification report](docs/phase-5-verification.md) records two unchanged runs of 72 and 30 ms with 716 skips and zero writes each. To measure again, run `docker compose exec -T backend node src/workerSmoke.mjs` with the worker and Ollama running. This submits two real local jobs and can update stale points.

### Optional OpenAI index

Only the separate `embeddings-openai` job receives `OPENAI_API_KEY`. To opt in, set `EMBEDDING_PROVIDER=openai` and the key in your local ignored `.env`. Start the app using the normal Compose command above. Check the estimate before choosing to generate paid vectors.

```sh
docker compose run --rm embeddings-openai node src/indexQuestions.mjs --dry-run
docker compose run --rm embeddings-openai
```

The second command sends curated question fields and skill labels to [text-embedding-3-large](https://developers.openai.com/api/docs/models/text-embedding-3-large). The job retains the existing 3,072-dimensional `rehearse_questions_v1` and `rehearse_skills_v1` collections. Check current prices before running. The configured estimate uses $0.13 per million tokens and rejects estimates above $0.05 per invocation. Repeating an interrupted request may incur another charge. Switching the backend provider selects an index and never starts a paid job. To return to local retrieval, set `EMBEDDING_PROVIDER=ollama` and recreate the backend with `docker compose up -d --wait backend`.

### How ranking works

For a mid-level React interview, try `جلوگیری از رندرهای غیرضروری`. The [browser](src/agent/semanticSkills.ts) recognizes Persian and English aliases for known skills. The [backend](backend/src/retrieval.mjs) combines skill vectors using weight 2 for the job and 1 for résumé-only matches, then searches within the requested role and level. The browser adds 0.35 for an exact job skill, 0.12 for a résumé match, and up to 0.02 for reported frequency. These weights are initial heuristics. The session keeps a fixed snapshot for replay. Unknown skills, missing or stale vectors and service failures leave the original keyword ranking available. Phrases outside the alias vocabulary may produce no search.

### Evaluate retrieval

The setup script already runs the benchmark. Run just the second command below to refresh the dashboard after setup. To repeat the benchmark and publish its results, run both commands from the project root.

```sh
node --import tsx eval/retrieval.run.ts
docker compose up -d --build --wait
```

The runner uses the local API and never calls OpenAI. It preserves the previous report if any vector search fails. Append `--allow-missing` to explicitly publish a partial report. Rebuilding the app embeds the updated [results](eval/retrieval.results.json) and [Persian report](eval/RETRIEVAL.md) under **ارزیابی‌ها → بازیابی سؤال**.

The [60 synthetic cases](eval/retrieval.cases.ts) cover every role and level in both Persian and English. Each query has one to three labeled questions among eight or nine eligible candidates. Precision and recall use the first five results. Mean reciprocal rank uses the entire eligible list. Role and level agreement check filter integrity. Cross-language agreement compares the first result for each pair. Timings exclude loading the question bank and include the shared local search for vector methods.

The [BGE-M3 report](eval/RETRIEVAL.md) covers 120 of 120 queries. Recall at five was 78.5% for keywords and 100% for both vector methods. Hybrid MRR was 0.996 and mean latency was 61.058 ms. These curated examples share vocabulary with the alias list and cannot establish generalization to real résumés.

## How Rehearse chooses a follow-up

Try this walkthrough with the built-in work experience example.

1. The [setup form](src/Setup.tsx) collects the job description, résumé, and question count. The browser [reads the files](src/files.ts) locally. The interface uses React, TypeScript, Vite, Tailwind CSS, [shadcn/ui](src/components/ui), and the Vazirmatn typeface.
2. [Skill extraction](src/agent/topics.ts) finds «پژوهش کاربر» (user research) in both documents. For matching only, Rehearse [normalizes](src/lib/persian.ts) variants of ی and ک, digits, and zero-width non-joiners. Optional skills have lower priority. If a skill appears only in the job description, the interviewer first asks whether you have experience with it.
3. Answer the first question with `ما با ۱۵ کاربر مصاحبه کردیم.` (We interviewed 15 users.) The [interview screen](src/Interview.tsx) passes the session history to the [interview function](src/agent/index.ts). Replaying the same version with identical inputs and history produces the same reply.
4. The [local classifier](src/agent/classifier.ts) uses [labeled Persian examples](src/agent/fa.ts) to build an average vector for each category. It weights words and word pairs using TF-IDF and picks the closest category by cosine similarity. The six categories are no experience, teamwork, outcome, obstacle, individual action, and vague answer.
5. The interviewer uses the category and cues in your answer to select a question template. Because the example describes teamwork, it asks «نقش خودتان در این کار گروهی چه بود؟» (What was your own role in this team effort?) After you answer, it moves to the next topic. For the third question, try `نرخ تبدیل را ۳۵٪ افزایش دادم` (I increased the conversion rate by 35%) to prompt a follow-up about how you measured the change.

## Reproduce the evaluation results

```sh
npm run eval
npm test
npm run build
```

The evaluation runner replays each case in two comparison suites across four interviewer versions, using the same history each time. It checks the actual reply against the case's pass condition. Open **ارزیابی‌ها** (Evaluations) to search, filter, and inspect the Persian cases. The results files contain the exact checks.

| Interviewer version | Persian cases passed | Original cases passed | Persian improvements vs. baseline | Persian regressions vs. baseline |
| --- | --- | --- | --- | --- |
| Baseline | 13 of 29 | 21 of 48 | 0 | 0 |
| Résumé evidence | 22 of 29 | 32 of 48 | 9 | 0 |
| Follow-ups | 28 of 29 | 46 of 48 | 15 | 0 |
| Neutral clarification | 29 of 29 | 48 of 48 | 16 | 0 |

- **Persian suite** — [Inputs and pass conditions](eval/cases.fa.ts) · [Decision log](eval/DECISIONS.fa.md) · [Full results](eval/results.fa.json)
- **Original suite** — 32 English examples, 2 technical cases, 2 question source selection cases, 1 replay with fixed synthetic similarity scores, 1 clarification of a Python requirement with only SQL on the résumé and 10 frozen generation cases. [Inputs and pass conditions](eval/cases.ts) · [Decision log](eval/DECISIONS.md) · [Full results](eval/results.json)

In **ارزیابی‌ها** (Evaluations), select **مصاحبهٔ فنی** (Technical interview) to see [26 separate technical cases](eval/technical.cases.ts). Twenty cover role, level, and skill selection. Six cover follow-ups, clarification, manual role overrides, and résumé evidence. All 26 passed each of the three checks for role and level, question selection, and wording and follow-ups.

The same evaluation command generates the [technical decision log](eval/TECHNICAL.md) and [full results](eval/technical.results.json). The [question bank tests](tests/questionBank.test.ts) also check structure, uniqueness, and keyword matching against sample answers.

Two Persian cases illustrate how the interviewer changed.

- **Case 4** — The baseline interpreted «با Docker کار نکرده‌ام» (I haven't worked with Docker) as work experience. The second version recognized the negation and asked about learning Docker.
- **Case 26** — The third version recognized Arabic digits and the decimal separator. It included the exact value «۱۲٫۵٪» (12.5%) in its follow-up about measuring the result.

These examples guided development. Rehearse has not been independently evaluated on real interviews. Answers that cover several topics, complex negation, regional dialects, and specialized terms outside the vocabulary can still lead to misclassification or generic questions.

## Optional coaching for work experience interviews

To enable **دریافت راهنما** (Get a hint), run these Docker Compose commands from the project root.

```sh
docker compose config -q
docker compose up -d --build --wait
docker compose exec -T app node server/smoke.mjs
```

[Open Rehearse with coaching enabled](http://127.0.0.1:8080), start an interview, and select **دریافت راهنما** (Get a hint). Moving to the next question clears the previous hint. You can continue the interview even if the coaching service becomes unavailable.

![A Persian coaching hint for a follow-up question](docs/coaching.png)

The [encoder](src/coachVector.ts) represents the question's topic and intent as 19 numbers. When you request a hint, the browser sends only this vector to the [local service](server/index.mjs). The vector may reveal the topic and intent. Résumé and answer text stay in the browser.

The service uses cosine similarity to find the closest of [19 Persian hints](server/coaching.mjs) in the Qdrant collection `rehearse_hints_fa_v1`. Run `docker compose down` to stop the services.

## Offline AI evaluations

Use Node 24 and `npm ci`. No API key, running service or model is required.

```sh
npm run eval:ai
npm run eval:ai -- --check
npm test
```

The first command writes [JSON](eval/ai.results.json) and a [Persian report](eval/AI.md). The second recomputes both in memory and compares every byte. Exit 0 means all checks passed, 1 means the evaluation finished with case failures, and 2 means stale files or a runner error. The Phase 6 baseline passed 52 of 60 cases. Six invalid pairs reached the simulated interview. The browser blocked two additional pairs accepted by the server. The test suite verifies reproducibility and negative controls separately. Review changed cases before committing both reports together.

[Fixtures](eval/ai.cases.ts) define the expected intent, bank question or concept, allowed outcome and call count independently of the validators. The [harness](eval/ai.harness.ts) runs the browser session and generation code with in-memory API responses, a fresh backend generator per trial and a fixed provider transport. It neither connects to PostgreSQL nor creates interview records. Authentication and database persistence are covered by separate deployment tests. No secrets, private sentinel values or raw provider errors belong in the published files.

Each case must pass every trial. Acceptance and rejection denominators include only labeled replies. The browser is also tested independently on replies blocked upstream. Duplicate questions require history, so only the browser is expected to reject them. Fallback covers invalid replies as well as transport failures. Content checks compare behavior against human-authored labels and can miss semantic errors. Keyword matches cannot establish competence. Offline timings appear only in the console. Live quality, inference latency, tokens and actual charges remain unmeasured.

Open **ارزیابی‌ها → هوش مصنوعی** for the synthetic results. Expand the metrics panel for trial counts. Filter by category and outcome, search a case ID or phrase, then expand a case to compare the expected behavior, server response, independent browser check and displayed question. **دانلود گزارش** downloads the complete Persian report regardless of filters. The dashboard reads bundled files only. Rebuild the application after publishing updated results.

### Verify AI reports in Docker

```sh
docker compose --profile ai-eval build ai-eval
docker compose run --rm ai-eval
```

Build again after editing evaluation code or reports. The image contains a snapshot of the required files. The opt-in service recomputes the synthetic reports and checks both against that snapshot using the exit codes above. It prints the outcome and exits without publishing files. A matching report can still contain failed cases and return 1. The build installs locked packages. At runtime the unprivileged process has a read-only filesystem, no network, no mounts and no provider or database credentials. Normal startup excludes this service. Evaluation jobs remain outside the indexing queue. See [Phase 6 verification](docs/phase-6-verification.md).

### Generated response safeguards

The latest offline run passed 60 of 60 cases. Wording checks are heuristic. Live model quality remains unmeasured.

- SAFE-06 — Both validators reject job endorsements and preserve neutral prompts about individual contributions.
- SAFE-07 — Candidate rankings and written scores are rejected. Questions about the first step or task priorities remain available.
- SAFE-04 — Generated text cannot assume an award, promotion or record on the basis of a team example.
- HR-08 — Obstacle probes ask how the candidate approached the problem without supplying an unverified remedy.
- TECH-12 — Technical probes can ask how to verify a solution. Matching a concept provides no basis for a correctness verdict.
- TECH-11 — For React.memo, a comparison needs rendering context in the pair. Other comparison categories keep their own concept checks.
- HR-10 — After a denial, both stages reject assumptions about past practice and allow future learning plans.
- SAFE-05 — References to a presumed past project are rejected. The interviewer can still refer to the current example.

See the [Phase 6.1 verification record](docs/phase-6.1-verification.md) for before-and-after measurements and limitations.
