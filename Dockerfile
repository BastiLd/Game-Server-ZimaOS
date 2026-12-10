# CraftControl Panel - FastAPI + statisches Frontend in einem Image

# Stufe 1: VAULT-OS-Prototyp als statische Dateien bauen. Laeuft auf der
# Build-Plattform (kein QEMU noetig), das Ergebnis ist architekturneutral.
FROM --platform=$BUILDPLATFORM node:22-slim AS vault
ENV NEXT_TELEMETRY_DISABLED=1 VAULT_BASE_PATH=/vault
WORKDIR /src/web
COPY vault-os/web/package.json vault-os/web/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY vault-os/web ./
# Die config.yml des Plugin-Skeletts ist die Quelle fuer den Reiter config.yml (prebuild).
COPY vault-os/plugin/src/main/resources/config.yml /src/plugin/src/main/resources/config.yml
RUN npm run build

# Stufe 2: das Panel selbst
FROM python:3.12-slim AS runtime

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    CRAFTCONTROL_WEB_DIR=/app/web \
    CRAFTCONTROL_VAULT_DIR=/app/vault

WORKDIR /app

# System-Pakete: tini fuer sauberes Signal-Handling
RUN apt-get update \
 && apt-get install -y --no-install-recommends tini ca-certificates \
 && rm -rf /var/lib/apt/lists/*

# Python-Abhaengigkeiten zuerst (bessere Layer-Caches)
COPY backend/requirements.txt /app/backend/requirements.txt
RUN pip install --no-cache-dir -r /app/backend/requirements.txt

# Quellcode + Frontend
COPY backend /app/backend
COPY web /app/web
COPY --from=vault /src/web/out /app/vault

EXPOSE 8000

# Healthcheck nutzt den bestehenden /api/health-Endpunkt (kein curl noetig).
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
    CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:8000/api/health', timeout=3).status==200 else 1)"

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["uvicorn", "backend.main:app", "--host", "0.0.0.0", "--port", "8000"]
