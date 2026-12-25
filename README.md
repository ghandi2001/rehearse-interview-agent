# Rehearse

Rehearse is a mock HR interviewer for an English-speaking candidate preparing for a particular role. Give it a job description and résumé. It asks one question at a time, follows up on what you say, and produces a downloadable transcript with practice tips. It does not score candidates.

## Run locally

Use Node.js 24 and npm. From the project directory run

```sh
npm ci
npm run dev
```

Open [the practice screen](http://127.0.0.1:5173) or use the address Vite prints. No model download, database or API key is needed for this mode. For a production build run `npm run build`, then `npm run preview`.

1. Choose **Use sample data** or paste both documents. Upload supports TXT and selectable-text PDF files up to 10 MB and 50,000 characters each. Scans need OCR first.
2. Select **4**, **6** or **8** total questions and choose **Start interview**. Follow-ups count toward this total.
3. Answer in English. Use Ctrl+Enter or Cmd+Enter to submit. Try “rephrase” to clarify without advancing, **Skip question** to advance, or **End interview** to finish early.
4. Download the review before reloading. The app keeps the session in memory. Visits to **Evaluations** preserve an in-progress interview.

## A request you can demonstrate

Click **Use sample data** and start. The job and résumé both mention user research. Answer the first question with “We spoke to five customers.”

1. [Setup](src/Setup.tsx) collects the two texts and question limit. [File reading](src/files.ts) extracts uploaded text in the browser.
2. [Topic selection](src/agent/topics.ts) finds whole skill names, keeps “user research” together and defers optional requirements. It checks the résumé for each topic. Missing, denied and currently studied skills have different openings.
3. [The interview screen](src/Interview.tsx) passes the setup and answer history to [the agent](src/agent/index.ts). Replaying the same history always produces the same result.
4. [The classifier](src/agent/classifier.ts) learns six category centers from labelled fragments. It represents words and adjacent word pairs as weighted features. Rare features carry more weight. The closest center by cosine similarity predicts a gap, team effort, result, obstacle, action or vague answer. Weak matches fall back to vague.
5. The policy handles commands and resolves competing signals. “We” without a personal action leads to **“What was your individual contribution to that team effort?”** The next answer finishes this topic. Try “I reduced drop-off by 22%” on the next opening to trigger a measurement question instead.

This is a small local machine-learning model with explicit rules and question templates. You can trace every decision. The model cannot freely reason about a novel industry, verify a claim or understand every mixed answer.

## Reproduce the evaluation

```sh
npm run eval
npm test
npm run build
```

The runner uses [32 synthetic cases](eval/cases.ts) and replays the same inputs against three versions. Each case has a named behavior, setup, prior answers, question limit, pass condition and a regular expression checked against the exact reply. [The decision log](eval/DECISIONS.md) includes all replies and the reason for keeping or changing each behavior. [Machine-readable results](eval/results.json) include the check patterns. [The tests](tests/interview.test.ts) compare the saved evidence with the actual agent and check session behavior.

| Version | Passed | Improved vs baseline | Regressed vs baseline |
| --- | ---: | ---: | ---: |
| 1 · Substring matching and classifier | 16/32 | 0 | 0 |
| 2 · Skill boundaries and résumé evidence | 27/32 | 11 | 0 |
| 3 · Commands and answer-specific follow-ups | 32/32 | 16 | 0 |

Case 5 shows why résumé grounding matters. The job requires Python and the résumé lists only SQL. The baseline asked about a previous Python project. Version 2 asked whether the candidate had ever used Python. Case 18 exposed a different issue. When the candidate had already supplied a percentage, version 3 asked how they measured it.

The score describes wording checks on development examples. There is no independent test set. Long negations, skills outside the dictionary, repeated questions and complex stories remain areas to test with real users. The practice tips are suggestions based on an answer category.

## Optional coaching with Docker

Docker Compose runs the production UI with a local Node service and a private Qdrant index. From the project directory run

```sh
docker compose up -d --build --wait
docker compose exec -T app node server/smoke.mjs
```

Open [the coaching version](http://127.0.0.1:8080). Choose **Get a hint** during an interview. The browser sends a numeric vector derived from the question category and topic to the local service. That vector can reveal topic and intent. Documents and raw answers stay in the browser. The service retrieves a hand-written practice hint by cosine similarity. If hints are unavailable, questions still work. Stop the services with `docker compose down`.

The feature encoder is in [coachVector.ts](src/coachVector.ts), the hint library is in [coaching.mjs](server/coaching.mjs), and the static server and API live in [index.mjs](server/index.mjs).
