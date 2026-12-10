import { existsSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const targetRoot = resolve(process.env.AGENT_REACH_ROOT || join(root, "backend"));
const binDir = resolve(targetRoot, ".agent-bin");
const toolDir = resolve(targetRoot, ".agent-tools");
const toolBinDir = resolve(targetRoot, ".agent-tools/bin");
const pythonDir = resolve(targetRoot, ".agent-python");
const release = "https://github.com/Panniantong/Agent-Reach/releases/latest/download/agent-reach.zip";
const localRelease = resolve(targetRoot, "vendor/agent-reach.zip");

function run(command, args, env = process.env) {
  const result = spawnSync(command, args, { cwd: root, env, stdio: "inherit", shell: false });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}

if (process.platform !== "win32") {
  run("sh", [resolve(root, "backend/scripts/install-agent-reach.sh")]);
} else {
  mkdirSync(binDir, { recursive: true });
  mkdirSync(toolDir, { recursive: true });
  mkdirSync(toolBinDir, { recursive: true });
  mkdirSync(pythonDir, { recursive: true });
  const env = {
    ...process.env,
    UV_TOOL_BIN_DIR: toolBinDir,
    UV_TOOL_DIR: toolDir,
    UV_PYTHON_INSTALL_DIR: pythonDir,
    UV_PYTHON_PREFERENCE: "only-managed",
    UV_PYTHON_DOWNLOADS: "manual",
    UV_LINK_MODE: "copy",
  };
  let uv = "uv";
  const localUv = [
    join(process.env.USERPROFILE || "", ".local", "bin", "uv.exe"),
    join(process.env.USERPROFILE || "", ".cargo", "bin", "uv.exe"),
  ].find(existsSync);
  if (localUv) uv = localUv;
  else {
    const check = spawnSync("where.exe", ["uv"], { encoding: "utf8" });
    if (check.status !== 0) {
      run("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", "irm https://astral.sh/uv/install.ps1 | iex"]);
      uv = [
        join(process.env.USERPROFILE || "", ".local", "bin", "uv.exe"),
        join(process.env.USERPROFILE || "", ".cargo", "bin", "uv.exe"),
      ].find(existsSync) || "uv";
    }
  }
  run(uv, ["python", "install", "3.12"], env);
  run(uv, ["tool", "install", "--python", "3.12", "--force", existsSync(localRelease) ? localRelease : release], env);
  const agent = [join(binDir, "agent-reach.exe"), join(binDir, "agent-reach")].find(existsSync);
  if (!agent) throw new Error("Agent-Reach was installed but its executable was not found.");
  run(agent, ["setup"], env);
  run(agent, ["version"], env);
}
