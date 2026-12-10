#!/bin/sh
set -eu

SCRIPT_BACKEND_DIR="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd -P)"
PROJECT_DIR="${AGENT_REACH_ROOT:-$SCRIPT_BACKEND_DIR}"
cd "$PROJECT_DIR"

mkdir -p .agent-bin
mkdir -p .agent-tools/bin
export UV_UNMANAGED_INSTALL="$PROJECT_DIR/.agent-bin"
export UV_TOOL_DIR="$PROJECT_DIR/.agent-tools"
export UV_TOOL_BIN_DIR="$PROJECT_DIR/.agent-tools/bin"
export UV_PYTHON_INSTALL_DIR="$PROJECT_DIR/.agent-python"
export PATH="$PROJECT_DIR/.agent-bin:$PROJECT_DIR/.agent-tools/bin:$PATH"
# Render's python3 shim prints setup logs during interpreter inspection.
# Restrict uv to its own Python installation so it never probes that shim.
unset UV_NO_MANAGED_PYTHON
unset UV_NO_PYTHON_DOWNLOADS
export UV_PYTHON_PREFERENCE=only-managed
export UV_PYTHON_DOWNLOADS=manual
export UV_LINK_MODE=copy

curl -fsSL https://astral.sh/uv/install.sh -o .agent-bin/install-uv.sh
sh .agent-bin/install-uv.sh
.agent-bin/uv python install 3.12
AGENT_REACH_PACKAGE="$PROJECT_DIR/vendor/agent-reach.zip"
if [ -f "$AGENT_REACH_PACKAGE" ]; then
  AGENT_REACH_SOURCE="$AGENT_REACH_PACKAGE"
else
  AGENT_REACH_SOURCE="https://github.com/Panniantong/Agent-Reach/releases/latest/download/agent-reach.zip"
fi
.agent-bin/uv tool install --force --python 3.12 "$AGENT_REACH_SOURCE"
AGENT_REACH_BIN="$PROJECT_DIR/.agent-bin/agent-reach"
UV_AGENT_BIN="$(.agent-bin/uv tool dir --bin)/agent-reach"
# uv commonly creates a symlink in its bin directory. Remove any stale or
# dangling launcher from a previous Windows/WSL deploy and copy a real file
# into the AppSail bundle so it remains executable after upload.
if [ -L "$AGENT_REACH_BIN" ] || [ -e "$AGENT_REACH_BIN" ]; then
  rm -f "$AGENT_REACH_BIN"
fi
if [ -x "$UV_AGENT_BIN" ]; then
  SITE_PACKAGES="$(find "$PROJECT_DIR/.agent-tools/agent-reach/lib" -type d -name site-packages -print -quit 2>/dev/null || true)"
  cat > "$AGENT_REACH_BIN" <<'LAUNCHER'
#!/bin/sh
set -eu
BASE="$(CDPATH= cd -- "$(dirname "$0")/.." && pwd -P)"
PYTHON="$BASE/.agent-tools/agent-reach/bin/python"
if [ ! -x "$PYTHON" ]; then
  PYTHON="$(find "$BASE/.agent-python" -type f -name 'python3.12' -perm -u+x -print -quit 2>/dev/null || true)"
fi
SITE_PACKAGES="$(find "$BASE/.agent-tools/agent-reach/lib" -type d -name site-packages -print -quit 2>/dev/null || true)"
if [ -z "$PYTHON" ] || [ ! -x "$PYTHON" ]; then
  echo "Agent-Reach Python runtime is missing." >&2
  exit 127
fi
export PYTHONPATH="$SITE_PACKAGES${PYTHONPATH:+:$PYTHONPATH}"
exec "$PYTHON" -m agent_reach.cli "$@"
LAUNCHER
  chmod +x "$AGENT_REACH_BIN"
fi
if [ ! -x "$AGENT_REACH_BIN" ]; then
  echo "Agent-Reach executable was not created in $PROJECT_DIR/.agent-bin" >&2
  exit 127
fi
"$AGENT_REACH_BIN" setup
"$AGENT_REACH_BIN" version
