import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

function walk(dir, files = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, files);
    else files.push(path);
  }
  return files;
}

const xmlFiles = walk(join(root, "components")).filter((path) => path.endsWith(".xml"));
const buttonGroupIds = new Map();

for (const path of xmlFiles) {
  const xml = readFileSync(path, "utf8");
  const ids = [...xml.matchAll(/<(ButtonGroup|ButtonGroupHoriz|ButtonGroupVert)\b[^>]*\bid="([^"]+)"/g)].map((match) => match[2]);
  if (ids.length > 0) buttonGroupIds.set(path.replace(/\.xml$/, ".bs"), ids);
  if (/<ButtonGroup\b/.test(xml) && /<ButtonGroup\b[^>]*\bcontent=/.test(xml)) {
    throw new Error(`${relative(root, path)} sets content on a ButtonGroup`);
  }
}

const scriptFiles = walk(join(root, "components")).filter((path) => path.endsWith(".bs"));
const problems = [];

for (const path of scriptFiles) {
  const source = readFileSync(path, "utf8");
  const ids = buttonGroupIds.get(path) ?? [];
  if (/\.content\s*=/.test(source) && (ids.length > 0 || /ButtonGroup/.test(source))) {
    for (const id of ids) {
      const nodeVar = source.match(new RegExp(`(\\w+)\\s*=\\s*m\\.top\\.findNode\\("${id}"\\)`));
      if (nodeVar && new RegExp(`${nodeVar[1]}\\.content\\s*=`).test(source)) {
        problems.push(`${relative(root, path)} sets content on ButtonGroup ${id}`);
      }
    }
    if (/CreateObject\("roSGNode",\s*"ButtonGroup"\)/.test(source) && /\.content\s*=/.test(source)) {
      problems.push(`${relative(root, path)} may set content on a created ButtonGroup`);
    }
  }
}

const unlock = readFileSync(join(root, "components/trial/UnlockScreen.bs"), "utf8");
assert(unlock.includes('m.buttons.buttons = [tr("Buy ($2.99 one-time)"), tr("Restore my purchase")]'), "unlock screen sets the ButtonGroup buttons array");
assert(!unlock.includes("m.buttons.content"), "unlock screen does not set the nonexistent ButtonGroup content field");
assert(unlock.includes('observeField("buttonSelected", "onUnlockButton")'), "unlock screen handles ButtonGroup buttonSelected");
assert(unlock.includes('startStoreRequest("catalog")'), "unlock screen reads the catalog price after the buttons are created");
assert(problems.length === 0, problems.join("; ") || "component scripts do not set content on ButtonGroup nodes");

const trialFiles = [
  "components/trial/UnlockScreen.bs",
  "components/trial/UnlockScreen.xml",
  "source/utils/rokuPay.bs",
  "source/utils/betterfinTrial.bs",
];
for (const rel of trialFiles) {
  const source = readFileSync(join(root, rel), "utf8");
  assert(!source.includes(".content ="), `${rel} does not assign a content field`);
}

console.log("PASS: trial and purchase components have no ButtonGroup content assignments");
