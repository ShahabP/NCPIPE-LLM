# One-shot build + run + open browser (macOS / zsh)
docker stop ncpipe 2>/dev/null || true
docker rm ncpipe 2>/dev/null || true
docker build -t ncpipe:latest .
docker run -d --name ncpipe --env-file .env -p 8000:8000 ncpipe:latest
printf "Waiting for service"; until curl -fsS http://localhost:8000/health >/dev/null 2>&1; do printf "."; sleep 1; done; echo ""
curl -s http://localhost:8000/health || true
open http://localhost:8000