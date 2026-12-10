import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const prepare = resolve(root, "backend/scripts/prepare-catalyst-build.js");
const prepared = spawnSync(process.execPath, [prepare], {
  cwd: root,
  env: process.env,
  stdio: "inherit",
});
if (prepared.error) throw prepared.error;
if (prepared.status !== 0) process.exit(prepared.status || 1);

const install = resolve(root, "backend/scripts/install-agent-reach.js");
const installed = spawnSync(process.execPath, [install], {
  cwd: root,
  env: { ...process.env, AGENT_REACH_ROOT: resolve(root, "catalyst-build/backend") },
  stdio: "inherit",
});
if (installed.error) throw installed.error;
if (installed.status !== 0) process.exit(installed.status || 1);

console.log("Catalyst predeploy completed.");
