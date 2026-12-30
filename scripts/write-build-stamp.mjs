import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const builtAt = new Date();
const parts = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
  timeZoneName: "short",
}).formatToParts(builtAt);

const value = (type) => parts.find((part) => part.type === type)?.value ?? "";
const stamp = `${value("month")} ${value("day")}, ${value("year")} ${value("hour")}:${value("minute")} ${value("dayPeriod")} ${value("timeZoneName")}`;

writeFileSync(
  join(root, "source/static/buildStamp.json"),
  `${JSON.stringify({ builtAt: builtAt.toISOString(), label: stamp }, null, 2)}\n`,
);

console.log(`Build stamp: ${stamp}`);
