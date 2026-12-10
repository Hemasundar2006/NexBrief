#!/bin/sh
set -eu

cd "$(dirname "$0")/.."
PROJECT_DIR="$(pwd -P)"
npm install --no-audit --no-fund
# ai-service is a sibling of backend, so Node resolves its imports from the
# repository root. Backend services also use root dependencies such as cloudinary.
npm install --prefix .. --no-audit --no-fund
node --input-type=module -e "import('../ai-service/qualification.js')"

mkdir -p .agent-bin
export UV_UNMANAGED_INSTALL="$PROJECT_DIR/.agent-bin"
export UV_TOOL_DIR="$PROJECT_DIR/.agent-tools"
export UV_TOOL_BIN_DIR="$PROJECT_DIR/.agent-bin"
export UV_PYTHON_INSTALL_DIR="$PROJECT_DIR/.agent-python"
export PATH="$PROJECT_DIR/.agent-bin:$PATH"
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
.agent-bin/uv tool install --force --python 3.12 https://github.com/Panniantong/Agent-Reach/releases/latest/download/agent-reach.zip
AGENT_REACH_BIN="$PROJECT_DIR/.agent-bin/agent-reach"
if [ ! -x "$AGENT_REACH_BIN" ]; then
  UV_AGENT_BIN="$(.agent-bin/uv tool dir --bin)/agent-reach"
  if [ -x "$UV_AGENT_BIN" ]; then
    cp "$UV_AGENT_BIN" "$AGENT_REACH_BIN"
    chmod +x "$AGENT_REACH_BIN"
  fi
fi
if [ ! -x "$AGENT_REACH_BIN" ]; then
  echo "Agent-Reach executable was not created in $PROJECT_DIR/.agent-bin" >&2
  exit 127
fi
"$AGENT_REACH_BIN" setup
"$AGENT_REACH_BIN" version
