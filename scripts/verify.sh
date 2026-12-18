#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."

python3 -m venv .venv
.venv/bin/pip install -r backend/requirements.txt ruff
(
  cd backend
  ../.venv/bin/pytest tests --cov=app --cov-report=term-missing
  ../.venv/bin/ruff check app tests migrations scripts
  ../.venv/bin/python scripts/evaluate_retrieval.py
)
npm ci
npm run lint
npm run typecheck
npm run build

echo "Aegis verification passed."
