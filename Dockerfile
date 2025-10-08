# ---------- Build frontend ----------
FROM node:20-alpine AS frontend-build
WORKDIR /app/client
COPY client/package*.json ./
RUN npm install --legacy-peer-deps || npm install
COPY client/ ./
RUN npm run build

# ---------- Build backend ----------
FROM python:3.11-slim AS backend
ENV PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    PYTHONDONTWRITEBYTECODE=1
WORKDIR /app

# System deps (Tk optional; install minimal libs; add procps for psutil if needed)
RUN apt-get update && apt-get install -y --no-install-recommends \
    build-essential \
    tk \
    libglib2.0-0 \
    libnss3 \
    libasound2 \
    curl \
    git \
    && rm -rf /var/lib/apt/lists/*

# Copy backend
COPY server/ ./server/

# Copy test functions (pipeline examples) into image for code-context feature
COPY test_functions/ ./test_functions/

# Copy requirements & install
COPY server/requirements.txt ./server/requirements.txt
RUN pip install --upgrade pip && pip install -r server/requirements.txt

# Copy built frontend into backend image
COPY --from=frontend-build /app/client/build ./client_build

# Add a simple static file route shim at runtime (served by Sanic) via env
ENV FRONTEND_BUILD_DIR=/app/client_build

# Expose port
EXPOSE 8000

# Default environment hints (override at runtime)
ENV OPENAI_MODEL=gpt-4o-mini

# Entrypoint runs backend; optionally disable Tk usage via ENV (no GUI in container)
ENV DISABLE_TK=1

# Copy entrypoint script
COPY docker/entrypoint.sh /entrypoint.sh
RUN chmod +x /entrypoint.sh

ENTRYPOINT ["/entrypoint.sh"]
