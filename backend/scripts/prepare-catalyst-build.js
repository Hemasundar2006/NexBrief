import { cpSync, existsSync, mkdirSync, rmSync } from "node:fs";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const build = join(root, "catalyst-build");

rmSync(build, { recursive: true, force: true });
mkdirSync(build, { recursive: true });

const copyOptions = {
  recursive: true,
  filter(source) {
    const normalized = source.replaceAll("\\", "/");
    return !normalized.includes("/.git/")
      && !normalized.endsWith("/.git")
      && !normalized.includes("/node_modules/")
      && !normalized.endsWith("/node_modules")
      && !normalized.endsWith("/.env")
      && !normalized.includes("/.env.")
      && !normalized.includes("/frontend/")
      && !normalized.endsWith("/frontend")
      && !normalized.includes("/catalyst-build/")
      && !normalized.endsWith("/catalyst-build")
      && !normalized.includes("/.agent-bin/")
      && !normalized.includes("/.agent-tools/")
      && !normalized.includes("/.agent-python/");
  },
};

for (const name of ["backend", "ai-service"]) {
  cpSync(join(root, name), join(build, name), copyOptions);
}
for (const name of ["package.json", "package-lock.json"]) {
  cpSync(join(root, name), join(build, name));
}

const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const install = spawnSync(npm, ["install", "--omit=dev", "--no-audit", "--no-fund"], {
  cwd: build,
  stdio: "inherit",
  // npm.cmd is a Windows command script. Node 24 requires shell execution
  // for spawning it reliably from a path that contains spaces.
  shell: process.platform === "win32",
});
if (install.error) throw install.error;
if (install.status !== 0) process.exit(install.status || 1);

if (!existsSync(join(build, "backend", "server.js"))) {
  throw new Error("Catalyst build is missing backend/server.js.");
}
console.log(`Catalyst build prepared at ${build}`);
