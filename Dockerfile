FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY index.html tsconfig.json components.json vite.config.ts ./
COPY public/ public/
COPY src/ src/
COPY eval/ eval/
ENV VITE_COACH=true
ENV VITE_DATABASE=true
RUN npm run build

FROM node:24-alpine
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY server/ ./server/
COPY src/coachVector.ts ./src/
USER node
EXPOSE 8080
CMD ["node", "server/index.mjs"]
