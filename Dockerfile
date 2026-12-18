# Stage 1: Build the Expo Web frontend bundle from mobile/
FROM node:22-bookworm-slim AS web-builder

WORKDIR /build/mobile
COPY mobile/package.json mobile/package-lock.json ./
RUN npm install --no-audit --no-fund

COPY mobile/ ./
RUN npx expo export --platform web --output-dir /build/static_web

# Stage 2: Serve both FastAPI backend + Expo Web SPA from one URL
FROM python:3.11-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    STATIC_WEB_DIR=/app/static_web

WORKDIR /app

COPY backend/requirements.txt ./requirements.txt
RUN pip install --no-cache-dir -r requirements.txt

COPY backend/ ./
COPY --from=web-builder /build/static_web /app/static_web

EXPOSE 8000

CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000}"]
