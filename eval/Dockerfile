FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
RUN npm ci --no-audit --no-fund
COPY src/agent/ ./src/agent/
COPY src/data/ ./src/data/
COPY src/i18n/fa.ts ./src/i18n/
COPY src/lib/persian.ts ./src/lib/
COPY src/api.ts src/files.ts src/interviewReport.ts ./src/
COPY backend/src/generation.mjs backend/src/openaiInterviewer.mjs ./backend/src/
COPY eval/ai.*.ts eval/ai.results.json eval/AI.md ./eval/
ENV TSX_DISABLE_CACHE=1
USER node
CMD ["node", "--import", "tsx", "eval/ai.run.ts", "--check"]
