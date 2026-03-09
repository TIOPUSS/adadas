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

FRONTEND_DIR="$WORKSPACE_DIR/frontend"
NEXT_BUILD="$FRONTEND_DIR/.next"
NEED_BUILD=false

if [ ! -d "$NEXT_BUILD" ]; then
  NEED_BUILD=true
elif [ ! -f "$NEXT_BUILD/.build_marker" ]; then
  NEED_BUILD=true
else
  NEWEST_SRC=$(find "$FRONTEND_DIR/src" -type f -newer "$NEXT_BUILD/.build_marker" 2>/dev/null | head -1)
  if [ -n "$NEWEST_SRC" ]; then
    NEED_BUILD=true
  fi
fi

if [ "$NEED_BUILD" = true ]; then
  echo "Building frontend for production..."
  cd "$FRONTEND_DIR" && npx next build 2>&1 | tail -20
  if [ $? -eq 0 ]; then
    date +%s > "$NEXT_BUILD/.build_marker"
    echo "Frontend build completed successfully"
  else
    echo "WARNING: Frontend build failed, falling back to dev mode"
    FALLBACK_DEV=true
  fi
else
  echo "Frontend build is up to date, skipping build"
fi

echo "Starting Backend on port 3002..."
cd "$WORKSPACE_DIR/backend" && npm run dev > /tmp/backend.log 2>&1 &
BACKEND_PID=$!
echo "Backend started (PID: $BACKEND_PID)"

echo "Starting Frontend on port 5001..."
if [ "$FALLBACK_DEV" = true ]; then
  cd "$FRONTEND_DIR" && BACKEND_PORT=3002 npx next dev --turbopack -p 5001 -H 0.0.0.0 > /tmp/frontend.log 2>&1 &
  echo "Frontend started in DEV mode (PID: $!)"
else
  cd "$FRONTEND_DIR" && BACKEND_PORT=3002 npx next start -p 5001 -H 0.0.0.0 > /tmp/frontend.log 2>&1 &
  echo "Frontend started in PRODUCTION mode (PID: $!)"
fi
FRONTEND_PID=$!

echo "Starting Proxy on port 5000..."
cd "$WORKSPACE_DIR" && FRONTEND_PORT=5001 BACKEND_PORT=3002 PROXY_PORT=5000 node proxy.cjs > /tmp/proxy.log 2>&1 &
PROXY_PID=$!
echo "Proxy started (PID: $PROXY_PID)"

echo "=== Application starting ==="
echo "  Frontend -> localhost:5001"
echo "  Backend  -> localhost:3002"
echo "  Proxy    -> localhost:5000 (main access point)"
echo ""
echo "Monitoring services..."

sleep 5
echo "--- Backend Status ---"
tail -10 /tmp/backend.log 2>/dev/null || echo "(no backend log yet)"
echo ""
echo "--- Proxy Status ---"
tail -5 /tmp/proxy.log 2>/dev/null || echo "(no proxy log yet)"
echo ""

wait $BACKEND_PID $FRONTEND_PID $PROXY_PID
