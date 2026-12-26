FROM node:24-alpine
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund
COPY backend/src ./src
COPY backend/migrations ./migrations
COPY backend/tests ./tests
COPY src/data ../src/data
COPY src/agent/generationPolicy.ts ../src/agent/
COPY src/lib/persian.ts ../src/lib/
COPY eval/technical.results.json ../eval/technical.results.json
ENV QDRANT_URL=http://qdrant:6333
USER node
EXPOSE 3000
CMD ["node", "src/index.mjs"]
