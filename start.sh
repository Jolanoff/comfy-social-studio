#!/usr/bin/env bash
set -uo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$ROOT_DIR/backend"
FRONTEND_DIR="$ROOT_DIR/frontend"
VENV_DIR="$BACKEND_DIR/.venv"
DOCKER_DIR="$ROOT_DIR/docker"
API_HOST="${API_HOST:-127.0.0.1}"
API_PORT="${API_PORT:-8000}"
WEB_HOST="${WEB_HOST:-127.0.0.1}"
WEB_PORT="${WEB_PORT:-4173}"
MODE="${1:-auto}"

have_command() {
  command -v "$1" >/dev/null 2>&1
}

start_with_docker() {
  if ! have_command docker; then
    echo "Docker is not installed, so docker mode is unavailable." >&2
    return 1
  fi

  local compose_cmd=(docker compose)
  if ! docker compose version >/dev/null 2>&1; then
    if have_command docker-compose; then
      compose_cmd=(docker-compose)
    else
      echo "Docker Compose is not available." >&2
      return 1
    fi
  fi

  echo "Starting backend and frontend with Docker Compose..."
  (
    cd "$DOCKER_DIR"
    exec "${compose_cmd[@]}" up
  )
}

ensure_backend_deps() {
  local py_minor_version
  py_minor_version="$(python3 -c 'import sys; print(f"{sys.version_info.major}.{sys.version_info.minor}")')"

  if [[ ! -x "$VENV_DIR/bin/python" ]] || [[ ! -f "$VENV_DIR/bin/activate" ]]; then
    rm -rf "$VENV_DIR"
    if ! python3 -m venv "$VENV_DIR"; then
      echo
      echo "Could not create backend virtualenv." >&2
      echo "Install python${py_minor_version}-venv (or python3-venv)" >&2
      echo "or run ./start.sh docker to use Docker instead." >&2
      return 1
    fi
  fi

  if [[ ! -f "$VENV_DIR/bin/activate" ]] || [[ ! -x "$VENV_DIR/bin/python" ]]; then
    echo "Backend virtualenv is incomplete. Delete backend/.venv and try again." >&2
    return 1
  fi

  # shellcheck disable=SC1091
  source "$VENV_DIR/bin/activate" || return 1
  python -m pip install -r "$BACKEND_DIR/requirements.txt" >/dev/null || return 1
}

ensure_frontend_deps() {
  local needs_install=0

  if [[ ! -d "$FRONTEND_DIR/node_modules" ]]; then
    needs_install=1
  fi
  if [[ ! -f "$FRONTEND_DIR/node_modules/.bin/vite" ]]; then
    needs_install=1
  fi
  if [[ ! -d "$FRONTEND_DIR/node_modules/@rollup/rollup-linux-x64-gnu" ]]; then
    needs_install=1
  fi

  if [[ "$needs_install" -eq 1 ]]; then
    rm -rf "$FRONTEND_DIR/node_modules"
    npm --prefix "$FRONTEND_DIR" install >/dev/null || return 1
  fi

  if [[ -f "$FRONTEND_DIR/node_modules/.bin/vite" ]]; then
    chmod +x "$FRONTEND_DIR/node_modules/.bin/vite" || true
  fi
  if [[ -f "$FRONTEND_DIR/node_modules/vite/bin/vite.js" ]]; then
    chmod +x "$FRONTEND_DIR/node_modules/vite/bin/vite.js" || true
  fi
}

cleanup() {
  local exit_code=$?
  trap - INT TERM EXIT
  if [[ -n "${BACKEND_PID:-}" ]] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    kill "$BACKEND_PID" 2>/dev/null || true
  fi
  if [[ -n "${FRONTEND_PID:-}" ]] && kill -0 "$FRONTEND_PID" 2>/dev/null; then
    kill "$FRONTEND_PID" 2>/dev/null || true
  fi
  wait 2>/dev/null || true
  exit "$exit_code"
}

start_locally() {
  trap cleanup INT TERM EXIT

  cd "$ROOT_DIR"
  ensure_backend_deps || return 1
  ensure_frontend_deps || return 1

  # shellcheck disable=SC1091
  source "$VENV_DIR/bin/activate" || return 1
  (
    cd "$BACKEND_DIR"
    exec uvicorn app.main:app --reload --host "$API_HOST" --port "$API_PORT"
  ) &
  BACKEND_PID=$!

  (
    cd "$FRONTEND_DIR"
    exec npm run dev -- --host "$WEB_HOST" --port "$WEB_PORT"
  ) &
  FRONTEND_PID=$!

  printf '\nComfy Social Studio is starting...\n'
  printf 'Backend:  http://%s:%s\n' "$API_HOST" "$API_PORT"
  printf 'Frontend: http://%s:%s\n\n' "$WEB_HOST" "$WEB_PORT"
  printf 'Press Ctrl+C to stop both.\n\n'

  wait -n "$BACKEND_PID" "$FRONTEND_PID"
}

case "$MODE" in
  docker)
    start_with_docker
    ;;
  local)
    start_locally
    ;;
  auto)
    if start_locally; then
      exit 0
    fi
    echo "Falling back to Docker mode..."
    start_with_docker
    ;;
  *)
    echo "Usage: ./start.sh [auto|local|docker]" >&2
    exit 1
    ;;
esac
