#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
export EMBEDDING_PROVIDER=ollama

# Use the current backend image for both indexing and retrieval.
docker compose up -d --build --wait ollama backend app
docker compose exec -T ollama ollama pull bge-m3
docker compose run --rm embeddings
node --import tsx eval/retrieval.run.ts
