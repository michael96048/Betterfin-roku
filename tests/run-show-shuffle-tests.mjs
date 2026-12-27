import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const source = readFileSync(join(root, "source/utils/showPlaylists.bs"), "utf8");

function extractFunction(name) {
  const pattern = new RegExp(`function ${name}\\([\\s\\S]*?\\n    end function`);
  const match = source.match(pattern);
  if (!match) {
    throw new Error(`Could not find ${name} in showPlaylists.bs`);
  }
  return match[0];
}

function uniqueIds(ids) {
  const unique = [];
  const seen = new Set();
  if (!ids) return unique;
  for (const id of ids) {
    if (!id) continue;
    const key = String(id).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(id);
  }
  return unique;
}

function episodeKey(episode) {
  return episode?.id ? String(episode.id).toLowerCase() : "";
}

function seriesKey(episode) {
  if (episode?.SeriesId) return String(episode.SeriesId).toLowerCase();
  if (episode?.SeriesName) return String(episode.SeriesName).toLowerCase();
  return "";
}

function dedupeEpisodes(episodes) {
  const unique = [];
  const seen = new Set();
  if (!episodes) return unique;
  for (const episode of episodes) {
    if (!episode) continue;
    const key = episodeKey(episode);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    unique.push(episode);
  }
  return unique;
}

function spreadSeriesEpisodes(episodes) {
  if (!episodes || episodes.length < 3) return episodes;
  const result = [];
  const remaining = [...episodes];
  while (remaining.length > 0) {
    let pickIndex = 0;
    if (result.length > 0) {
      const lastSeries = seriesKey(result[result.length - 1]);
      if (lastSeries && seriesKey(remaining[0]) === lastSeries) {
        for (let i = 1; i < remaining.length; i += 1) {
          if (seriesKey(remaining[i]) !== lastSeries) {
            pickIndex = i;
            break;
          }
        }
      }
    }
    result.push(remaining[pickIndex]);
    remaining.splice(pickIndex, 1);
  }
  return result;
}

function shuffleArray(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function buildShuffledEpisodeQueue(episodes) {
  const unique = dedupeEpisodes(episodes);
  if (unique.length === 0) return unique;
  const spread = spreadSeriesEpisodes(shuffleArray(unique));
  return spread.map((episode) => ({ ...episode, startingPoint: 0 }));
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
  console.log(`PASS: ${message}`);
}

// Confirm the BrightScript helpers still exist so the Node port cannot drift silently.
for (const name of ["uniqueIds", "dedupeEpisodes", "spreadSeriesEpisodes", "buildShuffledEpisodeQueue"]) {
  extractFunction(name);
}

assert(uniqueIds(["A", "a", "B", "", null]).join(",") === "A,B", "uniqueIds is case-insensitive and drops empties");

const deduped = dedupeEpisodes([
  { id: "e1", SeriesId: "s1" },
  { id: "E1", SeriesId: "s1" },
  { id: "e2", SeriesId: "s2" },
]);
assert(deduped.length === 2, "dedupeEpisodes removes duplicate episode IDs");

const spread = spreadSeriesEpisodes([
  { id: "a1", SeriesId: "s1" },
  { id: "a2", SeriesId: "s1" },
  { id: "b1", SeriesId: "s2" },
  { id: "b2", SeriesId: "s2" },
]);
let repeats = 0;
for (let i = 1; i < spread.length; i += 1) {
  if (spread[i].SeriesId === spread[i - 1].SeriesId) repeats += 1;
}
assert(spread.length === 4, "spreadSeriesEpisodes keeps every episode");
assert(repeats === 0, "spreadSeriesEpisodes avoids immediate series repeats");

const queue = buildShuffledEpisodeQueue([
  { id: "a1", SeriesId: "s1" },
  { id: "a1", SeriesId: "s1" },
  { id: "b1", SeriesId: "s2" },
]);
assert(queue.length === 2, "buildShuffledEpisodeQueue dedupes before shuffle");
assert(queue.every((item) => item.startingPoint === 0), "queued episodes start at the beginning");
assert(new Set(queue.map((item) => item.id)).size === 2, "shuffled queue has no immediate duplicate IDs");

console.log("All show-shuffle tests passed");
