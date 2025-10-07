#!/usr/bin/env bash
set -euo pipefail

# manual_run.sh
# Exact sequence (original 10 steps) but now automatically:
#  * Builds image
#  * Stops/removes any existing container
#  * Starts container (detached)
#  * Waits for health
#  * Opens browser (unless --no-open passed)
#  * Streams logs (foreground style)
#
# Usage:
#   ./manual_run.sh            # auto-open browser
#   ./manual_run.sh --no-open  # skip browser open
#   ./manual_run.sh --no-chat  # skip chat test
#
# Press Ctrl+C to stop log streaming (container keeps running); run
#   docker stop ncpipe
# to stop the container itself.

IMAGE_TAG="ncpipe:latest"
CONTAINER_NAME="ncpipe"
PORT=8000
OPEN_BROWSER=1
RUN_CHAT_TEST=1

for arg in "$@"; do
  case "$arg" in
    --no-open) OPEN_BROWSER=0 ; shift ;;
    --no-chat) RUN_CHAT_TEST=0 ; shift ;;
    *) echo "[warn] Unknown argument: $arg" ; shift ;;
  esac
done

step() { echo -e "\n[step] $1"; }

step "1. Ensure real OPENAI_API_KEY (leave unchanged if already set)"
if grep -q '^OPENAI_API_KEY=sk-your-key-here' .env 2>/dev/null; then
  echo "[info] Placeholder key detected. Please edit .env with your real key before continuing if you want live LLM."
else
  echo "[info] .env key seems non-placeholder (no action taken)."
fi

step "2. Show current key prefix (safety)"
if grep -q '^OPENAI_API_KEY=' .env; then
  grep OPENAI_API_KEY .env | sed 's/\(OPENAI_API_KEY=sk-[A-Za-z0-9]\{6\}\).*/\1.../';
else
  echo "[warn] No OPENAI_API_KEY line found in .env"
fi

step "3. Ensure model line exists"
if ! grep -q '^OPENAI_MODEL=' .env; then
  echo 'OPENAI_MODEL=gpt-4o-mini' >> .env
  echo "[info] Added OPENAI_MODEL=gpt-4o-mini"
else
  echo "[info] Model line present"
fi

step "4. Build image (${IMAGE_TAG})"
docker build -t ${IMAGE_TAG} .

step "5. Stop old container (ignore errors)"
docker stop ${CONTAINER_NAME} 2>/dev/null || true

step "6. Remove old container (ignore errors)"
docker rm ${CONTAINER_NAME} 2>/dev/null || true

step "7. Run container (detached)"
echo "[info] Starting container: ${CONTAINER_NAME} on port ${PORT} (detached)"
docker run -d --name ${CONTAINER_NAME} --env-file .env -p ${PORT}:8000 ${IMAGE_TAG} >/dev/null

step "8. Wait for health"
ATTEMPTS=40
printf "[wait] Checking http://localhost:${PORT}/health"
for i in $(seq 1 ${ATTEMPTS}); do
  if curl -fsS "http://localhost:${PORT}/health" >/dev/null 2>&1; then
    echo " -> healthy"; break
  fi
  printf '.'; sleep 0.5
  if [ "$i" -eq "$ATTEMPTS" ]; then
    echo "\n[error] Health check failed; showing last 40 log lines:" >&2
    docker logs --tail 40 ${CONTAINER_NAME} >&2 || true
    exit 1
  fi
done

if [ $RUN_CHAT_TEST -eq 1 ]; then
  step "9. Chat test"
  CHAT_JSON=$(curl -s -X POST http://localhost:${PORT}/chat -H 'Content-Type: application/json' -d '{"messages":[{"role":"user","content":"hello"}]}') || true
  if echo "$CHAT_JSON" | grep -q '"fallback": false'; then
    echo "[chat] Live model response OK"
  else
    echo "[chat] Fallback or error (no valid key or provider issue)"
  fi
fi

if [ $OPEN_BROWSER -eq 1 ]; then
  step "10. Open browser"
  APP_URL="http://localhost:${PORT}"
  OPEN_OK=0
  if command -v open >/dev/null 2>&1; then
    if open "$APP_URL" >/dev/null 2>&1; then
      OPEN_OK=1
      echo "[info] Requested macOS to open: $APP_URL"
    fi
  elif command -v xdg-open >/dev/null 2>&1; then
    if xdg-open "$APP_URL" >/dev/null 2>&1; then
      OPEN_OK=1
      echo "[info] Requested system to open: $APP_URL"
    fi
  fi
  if [ $OPEN_OK -ne 1 ]; then
    echo "[warn] Primary open methods failed (open/xdg-open). Trying fallbacks..."
    # Python webbrowser fallback
    if command -v python3 >/dev/null 2>&1; then
      if python3 - <<PYOPEN 2>/dev/null
import webbrowser, sys
url = sys.argv[1]
ok = webbrowser.open(url, new=2)
sys.exit(0 if ok else 1)
PYOPEN
      "$APP_URL"; then
        OPEN_OK=1
        echo "[info] Python webbrowser fallback succeeded: $APP_URL"
      fi
    fi
    # macOS AppleScript (direct Safari open regardless of running state)
    if [ $OPEN_OK -ne 1 ] && command -v osascript >/dev/null 2>&1; then
      if osascript -e "tell application \"Safari\" to open location \"$APP_URL\"" >/dev/null 2>&1; then
        OPEN_OK=1
        echo "[info] AppleScript Safari open issued: $APP_URL"
      fi
    fi
    if [ $OPEN_OK -ne 1 ]; then
      echo "[action] Please manually open: $APP_URL"
    fi
  fi
fi

step "11. Stream logs (Ctrl+C to detach; container keeps running)"
docker logs -f ${CONTAINER_NAME}

echo "[info] To stop container: docker stop ${CONTAINER_NAME}"
