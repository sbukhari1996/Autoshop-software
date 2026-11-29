#!/usr/bin/env bash
# Run this ON the production server (Ubuntu VM) from the repo root.
# Pulls latest main branch and rebuilds/restarts the stack.
set -euo pipefail

BRANCH="main"

if [[ -n "$(git status --porcelain)" ]]; then
  echo "Deployment stopped: the checkout has uncommitted changes. Preserve them before deploying." >&2
  exit 1
fi

echo "==> Fetching latest ${BRANCH}"
git fetch origin "${BRANCH}"
if ! git merge-base --is-ancestor HEAD "origin/${BRANCH}"; then
  echo "Deployment stopped: the current checkout contains commits not in origin/${BRANCH}." >&2
  exit 1
fi
if git show-ref --verify --quiet "refs/heads/${BRANCH}" && \
   ! git merge-base --is-ancestor "refs/heads/${BRANCH}" "origin/${BRANCH}"; then
  echo "Deployment stopped: local ${BRANCH} contains commits not in origin/${BRANCH}." >&2
  exit 1
fi
git checkout "${BRANCH}"
git merge --ff-only "origin/${BRANCH}"

echo "==> Building and starting containers"
docker compose -f docker-compose.yml -f docker-compose.prod.yml --env-file .env up -d --build

echo "==> Current status"
docker compose -f docker-compose.yml -f docker-compose.prod.yml ps
