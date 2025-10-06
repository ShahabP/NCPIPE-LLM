#!/usr/bin/env sh
set -e

echo "[entrypoint] ncpipe container starting..."
if [ -n "$OPENAI_API_KEY" ]; then
  echo "[entrypoint] LLM key detected. Model=${OPENAI_MODEL:-gpt-4o-mini}";
else
  echo "[entrypoint] No OPENAI_API_KEY provided (assistant will fallback).";
fi

# Sanic will serve the static build if present
if [ -d "$FRONTEND_BUILD_DIR" ]; then
  echo "[entrypoint] Serving React build from $FRONTEND_BUILD_DIR"
else
  echo "[entrypoint] WARNING: FRONTEND_BUILD_DIR missing; assistant UI may be unavailable."
fi

# Run backend (foreground)
exec python server/server.py
