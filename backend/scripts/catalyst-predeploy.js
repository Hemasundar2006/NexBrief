import { spawnSync } from "node:child_process";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const scripts = [
  resolve(root, "backend/scripts/install-agent-reach.js"),
  resolve(root, "backend/scripts/prepare-catalyst-build.js"),
];

for (const script of scripts) {
  const result = spawnSync(process.execPath, [script], {
    cwd: root,
    env: process.env,
    stdio: "inherit",
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}

console.log("Catalyst predeploy completed.");
