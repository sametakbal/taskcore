#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
API_DIR="$ROOT_DIR/apps/api"
WEB_DIR="$ROOT_DIR/apps/web"

BLUE='\033[0;34m'
GREEN='\033[0;32m'
YELLOW='\033[0;33m'
RED='\033[0;31m'
NC='\033[0m'

API_PID=""
WEB_PID=""

cleanup() {
  echo ""
  echo -e "${YELLOW}Stopping TaskCore services...${NC}"
  if [[ -n "$WEB_PID" ]] && kill -0 "$WEB_PID" 2>/dev/null; then
    kill "$WEB_PID" 2>/dev/null || true
  fi
  if [[ -n "$API_PID" ]] && kill -0 "$API_PID" 2>/dev/null; then
    kill "$API_PID" 2>/dev/null || true
  fi
  wait 2>/dev/null || true
  echo -e "${GREEN}All services stopped.${NC}"
}

trap cleanup INT TERM EXIT

# Load optional API env overrides
if [[ -f "$API_DIR/.env" ]]; then
  set -a
  # shellcheck disable=SC1091
  source "$API_DIR/.env"
  set +a
fi

export PORT="${PORT:-8080}"
export DATABASE_URL="${DATABASE_URL:-postgres://taskcore:taskcore_dev_password@localhost:5432/taskcore?sslmode=disable}"
export CORS_ORIGIN="${CORS_ORIGIN:-http://localhost:5173}"
export SEED_DEMO="${SEED_DEMO:-true}"

echo -e "${BLUE}==> Checking PostgreSQL (localhost:5432)...${NC}"
pg_ready() {
  if command -v pg_isready >/dev/null 2>&1; then
    pg_isready -h localhost -p 5432 >/dev/null 2>&1
  else
    nc -z localhost 5432 >/dev/null 2>&1
  fi
}

if ! pg_ready; then
  if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
    echo -e "${YELLOW}PostgreSQL is not running. Starting via Docker Compose...${NC}"
    (cd "$ROOT_DIR" && docker compose up -d postgres)
    for i in $(seq 1 30); do
      if pg_ready; then
        break
      fi
      sleep 1
    done
  fi
fi

if ! pg_ready; then
  echo -e "${RED}PostgreSQL is not reachable on localhost:5432.${NC}"
  echo "Start Docker Desktop and re-run ./start.sh, or start local PostgreSQL with DATABASE_URL configured."
  exit 1
fi

# If local PostgreSQL is running instead of Docker Compose, auto-create role & db if missing
if command -v psql >/dev/null 2>&1; then
  if ! psql "$DATABASE_URL" -c '\q' >/dev/null 2>&1; then
    echo -e "${YELLOW}Bootstrapping 'taskcore' role and database on local PostgreSQL...${NC}"
    psql -h localhost -p 5432 -d postgres -v ON_ERROR_STOP=1 <<'SQL' >/dev/null 2>&1 || true
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'taskcore') THEN
    CREATE ROLE taskcore WITH LOGIN PASSWORD 'taskcore_dev_password';
  END IF;
END
$$;
SQL
    if ! psql -h localhost -p 5432 -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'taskcore'" | grep -q 1; then
      psql -h localhost -p 5432 -d postgres -c "CREATE DATABASE taskcore OWNER taskcore;" >/dev/null
    fi
  fi
fi

echo -e "${GREEN}PostgreSQL is ready.${NC}"

# Ensure frontend dependencies exist
if [[ ! -d "$WEB_DIR/node_modules" ]]; then
  echo -e "${YELLOW}Installing frontend dependencies...${NC}"
  (cd "$WEB_DIR" && npm install)
fi

echo -e "${BLUE}==> Starting Go API on http://localhost:${PORT}${NC}"
(
  cd "$API_DIR"
  go run ./cmd/server 2>&1 | sed -u $'s/^/\033[0;34m[API]\033[0m /'
) &
API_PID=$!

# Wait for API health endpoint
API_READY=false
for i in $(seq 1 30); do
  if curl -sf "http://localhost:${PORT}/api/health" >/dev/null 2>&1; then
    API_READY=true
    break
  fi
  if ! kill -0 "$API_PID" 2>/dev/null; then
    echo -e "${RED}Go API exited unexpectedly. Check the logs above.${NC}"
    exit 1
  fi
  sleep 0.5
done

if [[ "$API_READY" != "true" ]]; then
  echo -e "${RED}Go API did not become healthy on port ${PORT}.${NC}"
  exit 1
fi

echo -e "${GREEN}==> Starting React Frontend on http://localhost:5173${NC}"
(
  cd "$WEB_DIR"
  npm run dev -- --host localhost 2>&1 | sed -u $'s/^/\033[0;32m[WEB]\033[0m /'
) &
WEB_PID=$!

echo ""
echo -e "${GREEN}==========================================================${NC}"
echo -e "${GREEN} TaskCore v2 is running!${NC}"
echo -e "  Frontend : ${GREEN}http://localhost:5173${NC}"
echo -e "  Backend  : ${BLUE}http://localhost:${PORT}/api/health${NC}"
echo -e "  Demo User: ${YELLOW}sara@taskcore.dev${NC} / ${YELLOW}Password123!${NC}"
echo -e "  Press Ctrl+C to stop both services."
echo -e "${GREEN}==========================================================${NC}"
echo ""

wait
