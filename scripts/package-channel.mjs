import { readFileSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = readFileSync(join(root, "manifest"), "utf8");
const major = manifest.match(/^major_version=(\d+)/m)?.[1];
const minor = manifest.match(/^minor_version=(\d+)/m)?.[1];
const build = manifest.match(/^build_version=(\d+)/m)?.[1];

if (!major || !minor || !build) {
  throw new Error("manifest is missing major_version, minor_version, or build_version");
}

const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
const zipName = `betterfin-${pkg.version}-roku-${build}.zip`;
rmSync(join(root, zipName), { force: true });
rmSync(join(root, "betterfin-roku.zip"), { force: true });

const packed = spawnSync("zip", ["-9", "-r", join(root, zipName), ".", "-x", "*.map"], {
  cwd: join(root, "build/staging"),
  stdio: "inherit",
});

if (packed.status !== 0) {
  throw new Error(`zip failed for ${zipName}`);
}

console.log(zipName);
