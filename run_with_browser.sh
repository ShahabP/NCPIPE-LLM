#!/usr/bin/env bash
set -euo pipefail

IMAGE_TAG="ncpipe:latest"
CONTAINER_NAME="ncpipe"
PORT=8000

if ! docker image inspect $IMAGE_TAG >/dev/null 2>&1; then
  echo "[host] Building image $IMAGE_TAG..."
  docker build -t $IMAGE_TAG .
fi

# Pass through OPENAI_API_KEY if set
ENV_ARGS=()
if [ -n "${OPENAI_API_KEY:-}" ]; then
  ENV_ARGS+=( -e OPENAI_API_KEY="$OPENAI_API_KEY" )
fi

# Remove any stopped container with same name
if docker ps -a --format '{{.Names}}' | grep -q "^$CONTAINER_NAME$"; then
  if docker ps --format '{{.Names}}' | grep -q "^$CONTAINER_NAME$"; then
    echo "[host] Stopping existing running container..."
    docker stop $CONTAINER_NAME >/dev/null
  fi
  echo "[host] Removing old container..."
  docker rm $CONTAINER_NAME >/dev/null
fi

echo "[host] Starting container..."
docker run -d \
  --name $CONTAINER_NAME \
  -p ${PORT}:8000 \
  "${ENV_ARGS[@]}" \
  $IMAGE_TAG

# Wait for readiness
printf "[host] Waiting for service on http://localhost:${PORT}"
for i in {1..40}; do
  if curl -fsS "http://localhost:${PORT}" >/dev/null 2>&1; then
    echo " -> ready"; break
  fi
  printf '.'; sleep 0.5
  if [ "$i" -eq 40 ]; then
    echo "\n[host] Timeout waiting for container."; exit 1
  fi
done

# Open browser (macOS open, Linux xdg-open, Windows fallback)
if command -v open >/dev/null 2>&1; then
  open "http://localhost:${PORT}" || true
elif command -v xdg-open >/dev/null 2>&1; then
  xdg-open "http://localhost:${PORT}" || true
else
  echo "[host] Open browser manually: http://localhost:${PORT}";
fi

echo "[host] Logs: docker logs -f $CONTAINER_NAME"
