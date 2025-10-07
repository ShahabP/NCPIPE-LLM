#!/usr/bin/env bash
# ---------------------------------------------------------------------------
# manual_commands_reference.sh
# This file preserves the original 10-step manual foreground sequence
# exactly as requested, for quick copy/consult. It DOES NOT execute
# everything automatically; it's a reference / runnable helper.
# You can: bash manual_commands_reference.sh  (it will execute sequentially)
# Or open it to copy individual lines.
# ---------------------------------------------------------------------------
set -euo pipefail

echo "[1] (If placeholder) Edit .env manually to insert your real OPENAI_API_KEY before running this script."   

# 2. Confirm the key is now in place (shows prefix only)
echo "[2] Showing OPENAI_API_KEY line (truncated):"
if grep -q '^OPENAI_API_KEY=' .env; then
  grep OPENAI_API_KEY .env | sed 's/\(OPENAI_API_KEY=sk-[A-Za-z0-9]\{6\}\).*/\1.../';
else
  echo "[warn] No OPENAI_API_KEY line found in .env";
fi

# 3. Ensure model line
echo "[3] Ensuring model line";
if ! grep -q '^OPENAI_MODEL=' .env; then
  echo 'OPENAI_MODEL=gpt-4o-mini' >> .env
  echo "[info] Added OPENAI_MODEL=gpt-4o-mini";
else
  echo "[info] Model line present";
fi

# 4. Build (or rebuild) image
echo "[4] Building image ncpipe:latest";
docker build -t ncpipe:latest .

# 5. Stop old container (ignore errors)
echo "[5] Stopping old container (if any)";
docker stop ncpipe 2>/dev/null || true

# 6. Remove old container (ignore errors)
echo "[6] Removing old container (if any)";
docker rm ncpipe 2>/dev/null || true

# 7. Run container foreground
echo "[7] Running container in foreground (Ctrl+C stops it)";
set +e
(
  set -e
  docker run --name ncpipe --env-file .env -p 8000:8000 ncpipe:latest
)
EXIT_CODE=$?
set -e

echo "[info] Container exited (code $EXIT_CODE). If you wanted it to keep running, rerun without Ctrl+C.";

cat <<'NEXT_STEPS'
# 8. (While running) Health check (in another terminal):
# curl -s http://localhost:8000/health
# 9. Chat test:
# curl -s -X POST http://localhost:8000/chat -H 'Content-Type: application/json' -d '{"messages":[{"role":"user","content":"hello"}]}'
# 10. Open app:
# open http://localhost:8000
NEXT_STEPS

echo "[done] Manual sequence reference complete."