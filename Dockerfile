FROM node:22-alpine AS builder

WORKDIR /app

# Install dependencies first so this layer is reused until the lockfile changes.
COPY airtouch_frontend/package.json airtouch_frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY airtouch_frontend .

# Declared after the install so a new commit hash only rebuilds the frontend.
# Vite reads VITE_* variables from the environment at build time.
ARG VITE_COMMIT_BRANCH=unknown
ARG VITE_COMMIT_HASH=unknown
RUN echo "Building frontend for ${VITE_COMMIT_BRANCH} @ ${VITE_COMMIT_HASH}" \
 && VITE_COMMIT_BRANCH="${VITE_COMMIT_BRANCH}" VITE_COMMIT_HASH="${VITE_COMMIT_HASH}" npm run build


FROM python:3.11-alpine

WORKDIR /app

ENV PYTHONUNBUFFERED=1 \
    AIRTOUCH_DATA_DIR=/data

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

RUN mkdir -p /data

COPY --from=builder /app/dist ./airtouch_frontend/dist
COPY *.py .

EXPOSE 5000

CMD ["python", "airtouch_flask.py"]
