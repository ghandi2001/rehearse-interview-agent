# Working on Rehearse

Rehearse helps a candidate practise a job interview. Keep feedback specific to the candidate’s own examples. Never infer a qualification from a job posting or turn the practice session into a hiring score.

## Mandatory approval before any change

1. Start with read-only inspection. Do not change any project files or run commands that write to the project before the user approves the plan. This applies to every feature, fix, refactor, dependency update, configuration change and documentation edit, including edits to this file.
2. Present a separate plan for each feature or fix. List every affected file by path under **Add**, **Modify**, **Rename or move** and **Delete**. Mark empty categories as **None**. Show both paths for moves and renames. Explain what will change in each file and why. Include tests, generated files and any removals from existing files.
3. Ask for explicit approval of that plan and wait. A request to implement a feature, silence or approval of a previous plan does not authorize changes.
4. Apply only the approved changes. If another file or a change in scope becomes necessary, stop, present the revised plan and wait for fresh approval before continuing.

## Project rules

- Use Persian for all user-facing text, including interview questions, feedback and hints. Set `lang="fa"` and `dir="rtl"` on the root HTML element and use a right-to-left layout throughout the app.
- Build every screen using only shadcn/ui components. Do not create custom UI components.
- Use a dark gray theme throughout the app, including forms, dialogs and menus.
- Give each feature and each bug fix its own Git commit. Keep its related tests and documentation in the same commit.

## Where to make changes

| Change | Entry point |
| --- | --- |
| Job skills, aliases and résumé evidence | `src/agent/topics.ts` |
| Labelled examples and TF-IDF classifier | `src/agent/classifier.ts` |
| Interview state, commands and follow-ups | `src/agent/index.ts` |
| Setup, interview and evaluation screens | `src/Setup.tsx`, `src/Interview.tsx`, `src/Evaluations.tsx` |
| Optional coaching button and features | `src/Coach.tsx`, `src/coachVector.ts` |
| Static serving, request validation and Qdrant | `server/index.mjs`, `server/coaching.mjs` |
| Container build and service configuration | `Dockerfile`, `compose.yaml`, `.dockerignore` |

## Editing the interviewer

- Keep `interview(setup, answers, version)` deterministic. The UI and evaluation runner replay the same history. Preserve historical versions for comparison.
- Define a synthetic case in `eval/cases.ts` before changing behavior. Include the intended behavior, exact input, pass condition and a check that distinguishes the failure. Add the corresponding decision in `eval/decisions.ts` at the same index.
- Run `npm run eval` after the change. Review every changed reply, including cases that still pass. Keep `eval/results.json` and `eval/DECISIONS.md` together. The runner generates both files.
- Keep training fragments separate from test inputs. Avoid making a test pass by matching the full input verbatim.
- Use synthetic documents in tests, screenshots and logs. Keep names, contact details, uploads and free-text answers out of server requests and database records.

## Editing the coaching index

- Both the browser and the server import the same feature encoder. Use Node-compatible erasable TypeScript in that module.
- Keep point IDs stable. Bump the collection suffix when changing vector dimensions, coordinate meanings or removing points. Startup performs an upsert and leaves older collections intact.
- Only a numeric vector may cross the coaching API. Treat the derived topic and intent as potentially sensitive. Do not log request bodies. Keep Qdrant inside the Compose network.
- The interview must remain usable while Qdrant is unavailable. Test the ordinary Vite build with coaching disabled and the Docker build with coaching enabled.

## Verification

Use Node 24 and `npm ci` for local work. Run `npm test`, `npm run eval` and `npm run build` as applicable. For deployment changes run `docker compose config -q`, `docker compose up -d --build --wait` and `docker compose exec -T app node server/smoke.mjs`. Check that the hint button returns relevant guidance and that moving to the next question clears the prior hint. Report any skipped checks.

## Docker architecture

- Use Docker Compose for application services. Publish only the app on loopback. Keep the backend, PostgreSQL and Qdrant private on the Compose network.
- The app serves the Persian frontend and proxies the backend API. The Node backend owns PostgreSQL access. The existing numeric coaching API continues to use Qdrant.
- Keep PostgreSQL data and the Qdrant coaching index in separate named volumes. Do not remove persistent volumes during routine builds or verification. Supply credentials through environment variables or mounted secrets. Never commit credentials.
- Apply versioned SQL migrations and repeatable, validated imports on startup. Seed the curated bank in `src/data/` and preserve question IDs and provenance. Never import raw downloads from `tmp/` into active interviews.
- Persist only anonymous structured progress. Keep documents, free-text answers, names and contact details in the browser. Restrict session reads and writes to the session holder. Keep local practice usable when services are unavailable.
- The roadmap reserves Compose services for embeddings (Phase 3), optional Ollama (Phase 4), a background worker (Phase 5) and AI evaluations (Phase 6). These are future phases requiring their own approval.
- Verify migrations, repeatable seeds, session access, persistence across restarts and the offline fallback alongside the existing checks. Use synthetic sessions for testing.
