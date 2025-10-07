#!/usr/bin/env bash
set -euo pipefail

# Rebuild & Run Helper Script for ncpipe
# --------------------------------------
# This script will:
#  1. Ensure .env exists (fail if missing)
#  2. (Optionally) detect placeholder OPENAI_API_KEY and prompt
#  3. Stop & remove existing container named ncpipe
#  4. Optionally remove dangling old ncpipe images (flag --prune-images)
#  5. Build latest image
#  6. Run container (detached) with .env
#  7. Wait for health endpoint
#  8. Run chat fallback test
#  9. Open browser (macOS/Linux) unless --no-open passed
# Usage:
#   ./rebuild_run.sh                # normal flow
#   ./rebuild_run.sh --prune-images # also remove old ncpipe:<none> images
#   ./rebuild_run.sh --no-open      # skip opening browser
#   ./rebuild_run.sh --foreground   # run in foreground instead of detached
#   COMPOSE=1 ./rebuild_run.sh      # (future flag placeholder)

IMAGE_TAG="ncpipe:latest"
CONTAINER_NAME="ncpipe"
PORT="8000"
OPEN_BROWSER=1
PRUNE_IMAGES=0
FOREGROUND=0

for arg in "$@"; do
  case "$arg" in
    --no-open) OPEN_BROWSER=0 ; shift ;;
    --prune-images) PRUNE_IMAGES=1 ; shift ;;
    --foreground) FOREGROUND=1 ; shift ;;
    *) echo "[warn] Unknown argument: $arg" ;;
  esac
done

if [ ! -f .env ]; then
  echo "[error] .env file not found. Copy .env.example to .env and add your OPENAI_API_KEY." >&2
  exit 1
fi

if grep -q "sk-your-key-here" .env; then
  echo "[warn] Placeholder OPENAI_API_KEY detected in .env. LLM will fallback. Continue anyway in 3s (Ctrl+C to abort)..."
  sleep 3
fi

echo "[step] 1/7 Stop existing container (if any)"
if docker ps --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
  docker stop ${CONTAINER_NAME} >/dev/null || true
fi
if docker ps -a --format '{{.Names}}' | grep -q "^${CONTAINER_NAME}$"; then
  docker rm ${CONTAINER_NAME} >/dev/null || true
fi

if [ $PRUNE_IMAGES -eq 1 ]; then
  echo "[step] 2/7 Prune dangling ncpipe images"
  docker images | awk '/ncpipe/ && $2=="<none>" {print $3}' | xargs -r docker rmi || true
fi

echo "[step] 3/7 Build image ${IMAGE_TAG}"
docker build -t ${IMAGE_TAG} .

RUN_FLAGS=( -p ${PORT}:8000 --env-file .env --name ${CONTAINER_NAME} )
if [ $FOREGROUND -eq 1 ]; then
  echo "[step] 4/7 Run container (foreground)"
  docker run "${RUN_FLAGS[@]}" ${IMAGE_TAG} &
  CONTAINER_PID=$!
else
  echo "[step] 4/7 Run container (detached)"
  docker run -d "${RUN_FLAGS[@]}" ${IMAGE_TAG}
fi

# Wait for health
echo -n "[step] 5/7 Waiting for health endpoint";
ATTEMPTS=40
for i in $(seq 1 $ATTEMPTS); do
  if curl -fsS "http://localhost:${PORT}/health" >/dev/null 2>&1; then
    echo " -> healthy"; break
  fi
  echo -n '.'
  sleep 0.5
  if [ "$i" -eq "$ATTEMPTS" ]; then
    echo "\n[error] Health check failed." >&2
    docker logs ${CONTAINER_NAME} | tail -n 80 >&2 || true
    exit 1
  fi
done

# Chat test (simple) - tolerant of absence of key
echo "[step] 6/7 Chat endpoint test"
CHAT_RESPONSE=$(curl -s -X POST http://localhost:${PORT}/chat -H 'Content-Type: application/json' -d '{"messages":[{"role":"user","content":"ping"}]}' || true)
FALLBACK=$(echo "$CHAT_RESPONSE" | grep -o 'fallback[^,}]*' || true)
if echo "$CHAT_RESPONSE" | grep -q '"fallback": false'; then
  echo "[info] Chat active (model responding)."
else
  echo "[info] Chat fallback (no valid key or provider error)."
fi

if [ $OPEN_BROWSER -eq 1 ]; then
  echo "[step] 7/7 Open browser"
  if command -v open >/dev/null 2>&1; then
    open "http://localhost:${PORT}" || true
  elif command -v xdg-open >/dev/null 2>&1; then
    xdg-open "http://localhost:${PORT}" || true
  else
    echo "[info] Open manually: http://localhost:${PORT}";
  fi
else
  echo "[info] Skipping browser open (requested)";
fi

echo "[done] Container '${CONTAINER_NAME}' running. View logs: docker logs -f ${CONTAINER_NAME}"