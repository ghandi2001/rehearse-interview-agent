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

[Open Rehearse](http://127.0.0.1:8080). At the start of a technical interview, the browser sends the role and experience level to the local server to select a set of questions. That set stays fixed for the session. The browser ranks questions and generates follow-ups. If it recognizes skills, it also requests similarity scores from the local retrieval API.

| Service | Purpose | Access or storage |
| --- | --- | --- |
| `app` | Serves the Persian interface, proxies API requests, and retrieves hints for work experience questions | Only port 8080 on the loopback interface is published by default |
| `backend` | Runs the API, database migrations, and imports using Node.js 24 and `pg` | Private Compose network |
| `postgres` | Stores the question bank and session progress in PostgreSQL 17 | `postgres_data` |
| `qdrant` | Stores the coaching index and optional technical question and skill indexes | `coaching` |
| `embeddings` | Explicit one-off indexing job using the backend image | Profile `index`, private network, outbound OpenAI API access |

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
| POST | `/api/interviews/{id}/finish` | Mark the session as finished |
| GET | `/api/interviews/{id}` | Review recorded turns |

### Privacy and offline practice

To read or update a session, send its token in the `Authorization` header using the `Bearer` prefix. The server stores only a hash of the token. The browser keeps the latest session ID and token in the current tab's `sessionStorage`.

After a reload, the setup screen shows the last session summary. Closing the tab or starting another session can remove access to that summary. The structured records remain in the database with no automatic expiration. Rehearse has no user accounts, and you cannot resume the conversation after reloading.

- **In the browser** — The job description, résumé, uploaded files, and answer text stay on your device.
- **During retrieval** — Only the role, level and up to 12 numeric skill IDs with weights reach the local search endpoint. These can reveal topics and their source. The service does not save these queries. The browser never sends interview text to OpenAI.
- **In the database** — Rehearse records the interview type, length, timestamps, and turn status. Technical sessions also include the role, level, question ID, and two keyword-match flags. Each main question and follow-up gets a separate turn. Asking for clarification uses no extra turn.
- **During an outage** — You can keep practicing with data already on your device. Unsaved changes from that session will not sync later. Start a new session when the service returns to record progress again.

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

[Question selection](src/agent/questionBank.ts) filters by role and level, then prioritizes skill matches in the job description, followed by résumé matches and finally reported frequency. [Answer feedback](src/agent/technicalFeedback.ts) matches phrases and selected synonyms. It can miss negation or valid paraphrases and may count a repeated term even when the answer shows little understanding. The interview itself makes no OpenAI requests.

### Enable semantic question selection

The default Docker startup works without an API key. To enable the optional index, first run the full Compose startup above. Supply `OPENAI_API_KEY` through the shell or the ignored root `.env` file. Only the explicit indexing job receives it. An OpenAI API project with available credits is required for generation.

```sh
docker compose run --rm embeddings node src/indexQuestions.mjs --dry-run
docker compose run --rm embeddings
docker compose run --rm embeddings node src/indexQuestions.mjs --dry-run
```

The first command checks missing or changed records without writing vectors or calling OpenAI. The middle command sends the bilingual questions, role, category, skills, expected concepts and standalone skill labels from the bundled bank to [text-embedding-3-large](https://developers.openai.com/api/docs/models/text-embedding-3-large). Check the current price before running. At the configured $0.13 per million tokens, the current bank of 80,507 UTF-8 bytes has a conservative upper estimate of $0.0105. The job rejects estimates above $0.05 per invocation, processes batches of up to 32 and reports token usage. It stops on the first failure without automatic retries. Repeating an interrupted request can incur another charge if its vectors were never saved.

The [indexer](backend/src/indexQuestions.mjs) uses stable IDs and fingerprints in `rehearse_questions_v1` and `rehearse_skills_v1`. Each uses 3,072 dimensions and cosine similarity. After a successful run the last command should report zero changes. Rebuild the backend and app together after editing the bank. Question and skill IDs must agree across the browser and backend. Keep the existing coaching collection separate.

For a mid-level React interview, try `جلوگیری از رندرهای غیرضروری`. The [browser](src/agent/semanticSkills.ts) recognizes Persian and English aliases for known skills. The [backend](backend/src/retrieval.mjs) combines skill vectors using weight 2 for the job and 1 for résumé-only matches, then searches within the requested role and level. The browser adds 0.35 for an exact job skill, 0.12 for a résumé match, and up to 0.02 for reported frequency. These weights are initial heuristics. The session keeps a fixed snapshot for replay. Unknown skills, missing or stale vectors and service failures leave the original keyword ranking available. Phrases outside the alias vocabulary may produce no search.

### Evaluate retrieval

With the app running and Node.js 24 dependencies installed, run the following from the project root. Export `REHEARSE_PORT` separately if the local port differs from 8080.

```sh
node --import tsx eval/retrieval.run.ts
docker compose up -d --build --wait
```

The runner uses the local API and never calls OpenAI. It preserves the previous report if any vector search fails. Append `--allow-missing` to explicitly publish a partial report. Rebuilding the app embeds the updated [results](eval/retrieval.results.json) and [Persian report](eval/RETRIEVAL.md) under **ارزیابی‌ها → بازیابی سؤال**.

The [60 synthetic cases](eval/retrieval.cases.ts) cover every role and level in both Persian and English. Each query has one to three labeled questions among eight or nine eligible candidates. Precision and recall use the first five results. Mean reciprocal rank uses the entire eligible list. Role and level agreement check filter integrity. Cross-language agreement compares the first result for each pair. Timings exclude loading the question bank and include the shared local search for vector methods.

The packaged run has keyword results only. The OpenAI project returned `credit_balance_exhausted` before any vectors were saved. Keyword recall at five was 78.47% overall, 56.94% in Persian and 100% in English. No conclusion about semantic or hybrid quality is possible from this run. These curated examples share vocabulary with the alias list and cannot establish generalization to real résumés.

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

The evaluation runner replays each case in two comparison suites across three interviewer versions, using the same history each time. It checks the actual reply against the case's pass condition. Open **ارزیابی‌ها** (Evaluations) to search, filter, and inspect the Persian cases. The results files contain the exact checks.

| Interviewer version | Persian cases passed | Original cases passed | Persian improvements vs. baseline | Persian regressions vs. baseline |
| --- | --- | --- | --- | --- |
| Baseline | 13 of 28 | 16 of 37 | 0 | 0 |
| Résumé evidence | 22 of 28 | 27 of 37 | 9 | 0 |
| Follow-ups | 28 of 28 | 37 of 37 | 15 | 0 |

- **Persian suite** — [Inputs and pass conditions](eval/cases.fa.ts) · [Decision log](eval/DECISIONS.fa.md) · [Full results](eval/results.fa.json)
- **Original suite** — 32 English examples, 2 technical cases, 2 question source selection cases and 1 replay with fixed synthetic similarity scores. [Inputs and pass conditions](eval/cases.ts) · [Decision log](eval/DECISIONS.md) · [Full results](eval/results.json)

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
