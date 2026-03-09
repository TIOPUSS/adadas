#!/bin/bash
trap "kill 0" EXIT

WORKSPACE_DIR="$(cd "$(dirname "$0")" && pwd)"

echo "=== Acelera CRM Setup & Start ==="

if [ ! -d "$WORKSPACE_DIR/backend/node_modules" ]; then
  echo "Installing backend dependencies..."
  cd "$WORKSPACE_DIR/backend" && npm install
  echo "Backend dependencies installed"
fi

if [ ! -d "$WORKSPACE_DIR/frontend/node_modules" ]; then
  echo "Installing frontend dependencies..."
  cd "$WORKSPACE_DIR/frontend" && npm install
  echo "Frontend dependencies installed"
fi

echo "Running database migrations..."
cd "$WORKSPACE_DIR/backend" && npx prisma migrate deploy 2>/dev/null || npx prisma db push --skip-generate 2>/dev/null || echo "DB migration skipped (may not be needed)"

mkdir -p "$WORKSPACE_DIR/backend/public/media"
mkdir -p "$WORKSPACE_DIR/backend/uploads"

FRONTEND_DIR="$WORKSPACE_DIR/frontend"
NEXT_BUILD="$FRONTEND_DIR/.next"

if [ ! -f "$NEXT_BUILD/prerender-manifest.json" ]; then
  echo "Building frontend for production..."
  cd "$FRONTEND_DIR" && NODE_ENV=production npx next build 2>&1 | tail -20
  if [ $? -ne 0 ]; then
    echo "WARNING: Production build failed"
  else
    echo "Frontend build completed"
  fi
else
  echo "Frontend production build exists, skipping build"
fi

BACKEND_PORT="${BACKEND_PORT:-3002}"
FRONTEND_PORT="${FRONTEND_PORT:-5001}"
PROXY_PORT="${PROXY_PORT:-5000}"

echo "Starting Backend on port $BACKEND_PORT..."
cd "$WORKSPACE_DIR/backend" && PORT=$BACKEND_PORT npx tsx src/index.ts > /tmp/backend.log 2>&1 &
BACKEND_PID=$!
echo "Backend started (PID: $BACKEND_PID)"

echo "Starting Frontend on port $FRONTEND_PORT (production mode)..."
cd "$FRONTEND_DIR" && BACKEND_PORT=$BACKEND_PORT BACKEND_URL="http://127.0.0.1:$BACKEND_PORT" npx next start -p $FRONTEND_PORT -H 0.0.0.0 > /tmp/frontend.log 2>&1 &
FRONTEND_PID=$!
echo "Frontend started in PRODUCTION mode (PID: $FRONTEND_PID)"

echo "Waiting for frontend to be ready..."
for i in $(seq 1 30); do
  if curl -s -o /dev/null http://localhost:$FRONTEND_PORT 2>/dev/null; then
    echo "Frontend is ready!"
    break
  fi
  sleep 1
done

echo "Starting Proxy on port $PROXY_PORT..."
cd "$WORKSPACE_DIR" && FRONTEND_PORT=$FRONTEND_PORT BACKEND_PORT=$BACKEND_PORT PROXY_PORT=$PROXY_PORT node proxy.cjs > /tmp/proxy.log 2>&1 &
PROXY_PID=$!
echo "Proxy started (PID: $PROXY_PID)"

echo "=== Application running ==="
echo "  Frontend -> localhost:$FRONTEND_PORT (production)"
echo "  Backend  -> localhost:$BACKEND_PORT"
echo "  Proxy    -> localhost:$PROXY_PORT (main access point)"
echo ""

sleep 3
echo "--- Backend Status ---"
tail -10 /tmp/backend.log 2>/dev/null || echo "(no backend log yet)"
echo ""
echo "--- Frontend Status ---"
tail -5 /tmp/frontend.log 2>/dev/null || echo "(no frontend log yet)"
echo ""
echo "--- Proxy Status ---"
tail -5 /tmp/proxy.log 2>/dev/null || echo "(no proxy log yet)"
echo ""

wait $BACKEND_PID $FRONTEND_PID $PROXY_PID
