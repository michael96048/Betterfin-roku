import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifestPath = join(root, "manifest");
const manifest = readFileSync(manifestPath, "utf8");
const major = manifest.match(/^major_version=(\d+)/m)?.[1];
const minor = manifest.match(/^minor_version=(\d+)/m)?.[1];
const build = manifest.match(/^build_version=(\d+)/m)?.[1];

if (!major || !minor || !build) {
  throw new Error("manifest is missing major_version, minor_version, or build_version");
}
if (!manifest.includes("betterfinDevHooks=true")) {
  throw new Error("sideload manifest must set betterfinDevHooks=true");
}

const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const zipName = `betterfin-${pkg.version}-roku.zip`;
const storeZipName = `betterfin-${pkg.version}-roku-store.zip`;
rmSync(join(root, zipName), { force: true });
rmSync(join(root, storeZipName), { force: true });
rmSync(join(root, "betterfin-roku.zip"), { force: true });

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: "inherit" });
  if (result.status !== 0) {
    throw new Error(`${command} ${args.join(" ")} failed`);
  }
}

function zipStaging(destination) {
  const packed = spawnSync("zip", ["-9", "-r", destination, ".", "-x", "*.map"], {
    cwd: join(root, "build/staging"),
    stdio: "inherit",
  });
  if (packed.status !== 0) {
    throw new Error(`zip failed for ${destination}`);
  }
}

zipStaging(join(root, zipName));

try {
  writeFileSync(manifestPath, manifest.replace("betterfinDevHooks=true", "betterfinDevHooks=false"));
  run("npm", ["run", "build"]);
  zipStaging(join(root, storeZipName));
} finally {
  writeFileSync(manifestPath, manifest);
  run("npm", ["run", "build"]);
}

console.log(zipName);
console.log(storeZipName);
