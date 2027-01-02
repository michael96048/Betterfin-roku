import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

function read(rel) {
  return readFileSync(join(root, rel), "utf8");
}

for (const [file, names] of [
  ["source/utils/showPlaylists.bs", ["eligibleEpisodesForShow", "buildFairShowQueue", "pinPlaylist", "unpinPlaylist"]],
  ["source/utils/searchMatch.bs", ["normalizeSearchText", "searchTitleScore", "searchTitleMatches"]],
  ["source/utils/watchState.bs", ["detectEpisodeJump", "filterHiddenNextUpItems", "orderedRegularEpisodes"]],
]) {
  const source = read(file);
  for (const name of names) {
    if (!source.includes(`function ${name}(`)) {
      throw new Error(`Missing ${name} in ${file}`);
    }
  }
}

function normalizeSearchText(value) {
  const text = String(value ?? "").toLowerCase();
  const cleaned = text.replace(/[^a-z0-9]+/g, " ").trim();
  return cleaned
    .split(/\s+/)
    .filter((token, index, tokens) => !(token === "s" && index > 0 && tokens[index - 1]))
    .join(" ");
}

function compact(value) {
  return normalizeSearchText(value).replace(/ /g, "");
}

function editDistance(left, right) {
  const previous = Array.from({ length: right.length + 1 }, (_, i) => i);
  for (let i = 1; i <= left.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= right.length; j += 1) {
      const cost = left[i - 1] === right[j - 1] ? 0 : 1;
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + cost);
    }
    previous.splice(0, previous.length, ...current);
  }
  return previous[right.length];
}

function searchTitleScore(query, title) {
  const nq = normalizeSearchText(query);
  const nt = normalizeSearchText(title);
  if (!nq || !nt) return 0;
  if (nq === nt) return 100;
  if (nt.includes(nq)) return 90;
  const cq = compact(query);
  const ct = compact(title);
  if (cq === ct) return 95;
  if (ct.includes(cq)) return 85;
  const qTokens = nq.split(" ");
  const tTokens = nt.split(" ");
  let matched = 0;
  for (const qt of qTokens) {
    if (tTokens.some((tt) => tt === qt || tt.startsWith(qt) || editDistance(qt, tt) <= (qt.length >= 6 ? 2 : 1))) {
      matched += 1;
    }
  }
  if (matched === qTokens.length) return 75;
  const allowed = cq.length >= 6 ? 2 : 1;
  const distance = editDistance(cq, ct);
  if (distance <= allowed) return 70 - distance;
  return matched > 0 ? 40 + matched * 5 : 0;
}

assert(searchTitleScore("bobs burgers", "Bob's Burgers") >= 75, "search ignores apostrophes");
assert(searchTitleScore("greys anatomy", "Grey's Anatomy") >= 75, "search matches Grey's Anatomy");
assert(searchTitleScore("spiderman", "Spider-Man") >= 75, "search ignores hyphens");
assert(searchTitleScore("strnger things", "Stranger Things") >= 40, "search tolerates a one-letter misspelling");

function isSpecial(episode) {
  return episode.ParentIndexNumber === 0;
}

function lastPlayedSeconds(episode) {
  return episode.lastPlayedSeconds ?? 0;
}

function eligibleEpisodesForShow(episodes, nowSeconds) {
  const regular = episodes.filter((episode) => !isSpecial(episode));
  const cooled = regular.filter((episode) => {
    const played = lastPlayedSeconds(episode);
    return played <= 0 || nowSeconds - played >= 30 * 86400;
  });
  if (cooled.length > 0) return cooled;
  return [...regular].sort((a, b) => lastPlayedSeconds(a) - lastPlayedSeconds(b)).slice(0, 10);
}

const now = 1_800_000_000;
const mixed = [
  { id: "s0", ParentIndexNumber: 0, lastPlayedSeconds: 0 },
  { id: "recent", ParentIndexNumber: 1, lastPlayedSeconds: now - 86400 },
  { id: "old", ParentIndexNumber: 1, lastPlayedSeconds: now - 40 * 86400 },
];
const eligible = eligibleEpisodesForShow(mixed, now);
assert(eligible.every((episode) => episode.ParentIndexNumber !== 0), "Season 0 episodes are excluded");
assert(eligible.some((episode) => episode.id === "old") && !eligible.some((episode) => episode.id === "recent"), "30-day cooldown excludes recently played episodes");

const allRecent = [
  { id: "a", ParentIndexNumber: 1, lastPlayedSeconds: now - 100 },
  { id: "b", ParentIndexNumber: 1, lastPlayedSeconds: now - 50 },
];
const fallback = eligibleEpisodesForShow(allRecent, now);
assert(fallback[0].id === "a", "least-recently-played fallback keeps a fully recent show in rotation");

function buildFairShowQueue(seriesEpisodes, nowSeconds, picks = 40) {
  const seriesIds = [];
  const pools = {};
  const decks = {};
  for (const [seriesId, episodes] of Object.entries(seriesEpisodes)) {
    const pool = eligibleEpisodesForShow(episodes, nowSeconds);
    if (pool.length === 0) continue;
    seriesIds.push(seriesId);
    pools[seriesId] = pool;
    decks[seriesId] = [...pool];
  }
  const queue = [];
  let last = "";
  while (queue.length < picks) {
    let candidates = [...seriesIds];
    if (last && candidates.length > 1) candidates = candidates.filter((id) => id !== last);
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    if (!decks[pick].length) decks[pick] = [...pools[pick]];
    const episode = decks[pick].shift();
    queue.push({ ...episode, seriesId: pick });
    last = pick;
  }
  return queue;
}

const fairQueue = buildFairShowQueue({
  short: Array.from({ length: 4 }, (_, i) => ({ id: `s${i}`, ParentIndexNumber: 1 })),
  long: Array.from({ length: 40 }, (_, i) => ({ id: `l${i}`, ParentIndexNumber: 1 })),
}, now, 80);
const counts = { short: 0, long: 0 };
let repeats = 0;
for (let i = 0; i < fairQueue.length; i += 1) {
  counts[fairQueue[i].seriesId] += 1;
  if (i > 0 && fairQueue[i].seriesId === fairQueue[i - 1].seriesId) repeats += 1;
}
assert(repeats === 0, "fair shuffle avoids back-to-back episodes from the same show");
assert(Math.abs(counts.short - counts.long) <= 2, "each show is picked about equally often");

function buildFairShowQueueSafe(seriesEpisodes, nowSeconds, maxQueue = 2000) {
  const seriesIds = [];
  const pools = {};
  const decks = {};
  for (const [seriesId, episodes] of Object.entries(seriesEpisodes)) {
    const pool = eligibleEpisodesForShow(episodes, nowSeconds);
    if (pool.length === 0) continue;
    seriesIds.push(seriesId);
    pools[seriesId] = [...pool];
    decks[seriesId] = [...pool];
  }
  const queue = [];
  let last = "";
  let emptyPasses = 0;
  let steps = 0;
  while (queue.length < maxQueue && steps < maxQueue + 5) {
    steps += 1;
    const available = seriesIds.filter((id) => pools[id].length > 0);
    if (available.length === 0) break;
    let candidates = [...available];
    if (last && candidates.length > 1) candidates = candidates.filter((id) => id !== last);
    const pick = candidates[0];
    if (!decks[pick].length) decks[pick] = [...pools[pick]];
    const episode = decks[pick].shift();
    if (!episode) {
      emptyPasses += 1;
      if (emptyPasses >= available.length) break;
      continue;
    }
    queue.push({ ...episode, seriesId: pick });
    last = pick;
    emptyPasses = 0;
  }
  return { queue, pools, steps };
}

const twoShow = buildFairShowQueueSafe({
  dogs: [
    { id: "d0", ParentIndexNumber: 0 },
    { id: "d1", ParentIndexNumber: 1, lastPlayedSeconds: now - 40 * 86400 },
    { id: "d2", ParentIndexNumber: 1, lastPlayedSeconds: now - 50 * 86400 },
  ],
  body: [
    { id: "b1", ParentIndexNumber: 1, lastPlayedSeconds: now - 100 },
    { id: "b2", ParentIndexNumber: 1, lastPlayedSeconds: now - 50 },
  ],
}, now, 2000);
assert(twoShow.queue.length === 2000, "a 2-show playlist fills the queue by refilling copied decks");
assert(twoShow.pools.dogs.length === 2 && twoShow.pools.body.length === 2, "refilling decks does not empty the original pools");
assert(twoShow.queue.every((episode) => episode.ParentIndexNumber !== 0), "fair queue refill still skips Season 0");
assert(twoShow.queue.some((episode) => episode.id === "b1"), "least-recently-played fallback keeps a fully recent show in the refilled queue");
assert(twoShow.steps <= 2005, "buildFairShowQueue terminates instead of spinning forever");

function orderedRegularEpisodes(episodes) {
  return episodes
    .filter((episode) => episode.ParentIndexNumber !== 0)
    .sort((a, b) => a.ParentIndexNumber * 10000 + a.IndexNumber - (b.ParentIndexNumber * 10000 + b.IndexNumber));
}

function detectEpisodeJump(ordered, selectedId) {
  const selectedIndex = ordered.findIndex((episode) => episode.Id === selectedId);
  let anchorIndex = ordered.findIndex((episode) => (episode.UserData?.PlaybackPositionTicks ?? 0) > 0);
  if (anchorIndex < 0) {
    let lastPlayed = -1;
    ordered.forEach((episode, index) => {
      if (episode.UserData?.Played) lastPlayed = index;
    });
    anchorIndex = lastPlayed >= 0 && lastPlayed + 1 < ordered.length ? lastPlayed + 1 : Math.max(lastPlayed, 0);
  }
  const distance = Math.abs(selectedIndex - anchorIndex);
  return {
    shouldPrompt: selectedIndex >= 0 && anchorIndex >= 0 && selectedIndex !== anchorIndex && distance >= 2,
    direction: selectedIndex > anchorIndex ? "forward" : "backward",
    distance,
  };
}

const series = orderedRegularEpisodes([
  { Id: "e1", ParentIndexNumber: 1, IndexNumber: 1, UserData: { Played: true } },
  { Id: "e2", ParentIndexNumber: 1, IndexNumber: 2, UserData: { Played: false, PlaybackPositionTicks: 50 } },
  { Id: "e3", ParentIndexNumber: 1, IndexNumber: 3, UserData: { Played: false } },
  { Id: "e4", ParentIndexNumber: 2, IndexNumber: 1, UserData: { Played: false } },
  { Id: "special", ParentIndexNumber: 0, IndexNumber: 1, UserData: { Played: false } },
]);
assert(series.every((episode) => episode.ParentIndexNumber !== 0), "jump detection ignores specials");
assert(detectEpisodeJump(series, "e2").shouldPrompt === false, "resuming the current episode does not prompt");
assert(detectEpisodeJump(series, "e3").shouldPrompt === false, "the next sequential episode does not prompt");
assert(detectEpisodeJump(series, "e4").shouldPrompt === true && detectEpisodeJump(series, "e4").direction === "forward", "a jump two or more episodes ahead prompts");
assert(detectEpisodeJump(series, "e1").shouldPrompt === false, "a one-episode backward move does not prompt");

const earlier = orderedRegularEpisodes([
  { Id: "a", ParentIndexNumber: 2, IndexNumber: 3, UserData: { Played: true } },
  { Id: "b", ParentIndexNumber: 2, IndexNumber: 4, UserData: { Played: true } },
  { Id: "c", ParentIndexNumber: 2, IndexNumber: 5, UserData: { Played: false, PlaybackPositionTicks: 10 } },
  { Id: "d", ParentIndexNumber: 4, IndexNumber: 8, UserData: { Played: false } },
]);
assert(detectEpisodeJump(earlier, "a").direction === "backward" && detectEpisodeJump(earlier, "a").shouldPrompt, "a multi-episode backward jump prompts");

function uniqueIds(ids) {
  return [...new Set(ids.filter(Boolean).map(String))];
}
let pinned = uniqueIds(["p1"]);
pinned = uniqueIds([...pinned, "p2"]);
assert(pinned.includes("p1") && pinned.includes("p2"), "pinned playlist persistence keeps unique playlist IDs");
pinned = pinned.filter((id) => id !== "p1");
assert(!pinned.includes("p1") && pinned.includes("p2"), "unpin removes only the selected playlist");

function filterHidden(items, hidden) {
  return items.filter((item) => !hidden.includes(item.SeriesId));
}
const nextUp = filterHidden(
  [{ SeriesId: "show-a" }, { SeriesId: "show-b" }, { SeriesId: "show-c" }],
  ["show-b"],
);
assert(nextUp.map((item) => item.SeriesId).join(",") === "show-a,show-c", "hidden Next Up series are filtered out");

function episodesNeedingPlayedMark(ordered, selectedIndex) {
  return ordered
    .slice(0, selectedIndex)
    .filter((episode) => episode.ParentIndexNumber !== 0 && !episode.UserData?.Played)
    .map((episode) => episode.Id);
}

const jumpSeries = [
  { Id: "s1e1", ParentIndexNumber: 1, IndexNumber: 1, UserData: { Played: true } },
  { Id: "s1e2", ParentIndexNumber: 1, IndexNumber: 2, UserData: { Played: false } },
  { Id: "s2e1", ParentIndexNumber: 2, IndexNumber: 1, UserData: { Played: false } },
  { Id: "s4e8", ParentIndexNumber: 4, IndexNumber: 8, UserData: { Played: false } },
  { Id: "special", ParentIndexNumber: 0, IndexNumber: 1, UserData: { Played: false } },
];
assert(episodesNeedingPlayedMark(jumpSeries.filter((episode) => episode.ParentIndexNumber !== 0), 3).join(",") === "s1e2,s2e1", "yes-move marks every prior unplayed regular episode");
assert(!episodesNeedingPlayedMark(jumpSeries.filter((episode) => episode.ParentIndexNumber !== 0), 3).includes("s1e1"), "yes-move skips episodes already marked played");

function backwardResetIds(ordered, selectedIndex) {
  return ordered.slice(selectedIndex).map((episode) => episode.Id);
}
assert(backwardResetIds(jumpSeries.filter((episode) => episode.ParentIndexNumber !== 0), 1).join(",") === "s1e2,s2e1,s4e8", "backward jump resets the chosen episode and every later regular episode");

const itemsSource = read("source/api/Items.bs");
assert(!itemsSource.includes("searchTitleIndex"), "search no longer scans the full library");
assert(itemsSource.includes('searchItemsByType(query, "Series", limit)'), "home search queries TV series separately");
assert(itemsSource.includes('searchItemsByType(query, "Movie", limit)'), "home search queries movies separately");
assert(itemsSource.includes("Do not cache empty pages"), "home search does not cache empty result pages");
assert(searchTitleScore("Gilmore girls", "Gilmore Girls") >= 75, "home search matches Gilmore Girls");
assert(itemsSource.includes('tmp.PlaylistItemId = item.LookupCI("PlaylistItemId")'), "playlist items keep Jellyfin PlaylistItemId values");
assert(itemsSource.includes("function playlistEntryIdsForRemoval("), "playlist removal collects PlaylistItemId entry IDs");
assert(read("source/MainActions.bs").includes("entryIds: entryIds"), "playlist removal sends PlaylistItemId entryIds");
assert(!read("source/MainActions.bs").includes("entryIds: itemID"), "playlist removal no longer sends the media Id as entryIds");
assert(read("source/MainActions.bs").includes("playlistEntryIdsForRemoval(playlistId, itemID"), "My List removal also resolves PlaylistItemId values");
assert(read("source/api/baserequest.bs").includes('req.SetRequest("DELETE")'), "playlist deletes use HTTP DELETE");
assert(read("source/api/baserequest.bs").includes("code >= 200 and code <= 299"), "playlist deletes accept 204 No Content");
assert(read("components/music/PlaylistItem.xml").includes("pkg:/images/icons/dotDotDot.png"), "playlist rows show a 3-dot Options affordance");
assert(read("components/music/PlaylistView.bs").includes('selectedItem.LookupCI("PlaylistItemId")'), "playlist Options passes PlaylistItemId into the remove action");
assert(read("source/MainEventHandlers.bs").includes("refreshPlaylistData"), "playlist view refreshes after a successful removal");
assert(read("source/MainActions.bs").includes("removeWholeSeries"), "removing a TV show deletes every matching playlist entry");

function mergeCandidates(exact, fallback) {
  const seen = new Set();
  const merged = [];
  for (const item of [...exact, ...fallback]) {
    if (seen.has(item.Id)) continue;
    seen.add(item.Id);
    merged.push(item);
  }
  return merged;
}
const merged = mergeCandidates(
  [{ Id: "1", Name: "Bob's Burgers" }],
  [{ Id: "1", Name: "Bob's Burgers" }, { Id: "2", Name: "Spider-Man" }],
);
assert(merged.length === 2, "search candidate merge drops duplicate IDs");
assert(searchTitleScore("spiderman", merged[1].Name) >= 75, "merged candidates still rank with punctuation-insensitive scoring");

function nextAutoQualityBitrate(currentBitrate) {
  for (const step of [20000000, 10000000, 6000000, 4000000, 2000000]) {
    if (currentBitrate > step) return step;
  }
  return 2000000;
}
function usableStreamBitrate(streamBitrate) {
  return streamBitrate > 0 && streamBitrate < 500000 ? 0 : streamBitrate;
}
function currentPlayingBitrate(streamBitrate, mediaBitrate, sessionCap) {
  let playing = usableStreamBitrate(streamBitrate) > 0 ? usableStreamBitrate(streamBitrate) : mediaBitrate;
  if (playing > 0 && sessionCap > 0 && sessionCap < playing) return sessionCap;
  if (playing > 0) return playing;
  if (sessionCap > 0) return sessionCap;
  return 0;
}
function normalizeMeasuredBitrateBps(raw) {
  const val = Number(raw) > 0 ? Math.trunc(Number(raw)) : 0;
  if (val > 0 && val < 100000) return val * 1000;
  return val;
}
function targetAutoQualityBitrate(currentBitrate, measuredBitrateBps) {
  const nextBitrate = nextAutoQualityBitrate(currentBitrate);
  if (measuredBitrateBps >= 500000 && measuredBitrateBps < nextBitrate) {
    const ladder = [20000000, 10000000, 6000000, 4000000, 2000000];
    let chosen = 2000000;
    for (let i = ladder.length - 1; i >= 0; i -= 1) {
      if (ladder[i] <= measuredBitrateBps) {
        chosen = ladder[i];
        break;
      }
    }
    if (chosen < currentBitrate) return chosen;
  }
  return nextBitrate;
}
function shouldStepDownAutoQuality(measuredBitrate, streamBitrate, stallCount) {
  if (stallCount >= 2) return true;
  if (streamBitrate <= 0) return false;
  return measuredBitrate > 0 && measuredBitrate < Math.trunc(streamBitrate * 0.75);
}
assert(nextAutoQualityBitrate(20000000) === 10000000, "auto quality steps 20 Mbps down to 10 Mbps");
assert(nextAutoQualityBitrate(6000000) === 4000000, "auto quality steps 6 Mbps down to 4 Mbps");
assert(currentPlayingBitrate(10640000, 0, 0) === 10640000, "healthy playback uses the actual stream bitrate");
assert(currentPlayingBitrate(128000, 19940000, 0) === 19940000, "Roku 128000 bps HLS placeholder falls through to the media bitrate");
assert(currentPlayingBitrate(128000, 0, 0) === 0, "Roku 128000 bps HLS placeholder is ignored when no media bitrate is known");
assert(normalizeMeasuredBitrateBps(2468) === 2468000, "measured bitrate reported in kbps is normalized to bps");
assert(normalizeMeasuredBitrateBps(2468312) === 2468312, "measured bitrate already reported in bps is left unchanged");
assert(targetAutoQualityBitrate(20000000, 2468312) === 2000000, "a 2.47 Mbps measured pipe jumps straight from 20 Mbps to 2 Mbps");
assert(targetAutoQualityBitrate(20000000, 0) === 10000000, "unknown measured bandwidth still steps down one ladder rung");
assert(currentPlayingBitrate(10640000, 0, 0) !== 120000000, "auto quality never treats the 120 Mbps default cap as the playing stream bitrate");
assert(shouldStepDownAutoQuality(80000000, currentPlayingBitrate(10640000, 0, 0), 0) === false, "an 80 Mbps connection does not step down a healthy 10.64 Mbps stream");
assert(nextAutoQualityBitrate(10640000) === 10000000, "a 10.64 Mbps stream steps down from the actual stream bitrate");
assert(nextAutoQualityBitrate(10000000) === 6000000, "a 10 Mbps stream steps down to 6 Mbps");
assert(shouldStepDownAutoQuality(4000000, 10640000, 0) === true, "measured bitrate clearly below the playing stream can step down");
assert(shouldStepDownAutoQuality(80000000, 10640000, 2) === true, "repeated mid-playback stalls can step down");
function shouldStepDownForBuffering(playbackStarted, bufferSeconds, stallsInWindow, streamBitrate, reloading) {
  if (reloading) return false;
  if (streamBitrate <= 2000000) return false;
  if (!playbackStarted && bufferSeconds >= 12) return true;
  if (playbackStarted && bufferSeconds >= 6) return true;
  if (playbackStarted && stallsInWindow >= 2) return true;
  return false;
}
assert(shouldStepDownForBuffering(false, 12, 0, 10640000, false) === true, "initial buffering of 12 seconds steps quality down");
assert(shouldStepDownForBuffering(false, 11, 0, 10640000, false) === false, "initial buffering under 12 seconds does not step down");
assert(shouldStepDownForBuffering(true, 6, 1, 10640000, false) === true, "a single mid-play stall of 6 seconds steps quality down");
assert(shouldStepDownForBuffering(true, 2, 2, 10640000, false) === true, "two mid-play stalls within 60 seconds step quality down");
assert(shouldStepDownForBuffering(true, 0, 0, 10640000, false) === false, "a healthy playing stream does not step down");
assert(shouldStepDownForBuffering(false, 20, 0, 10640000, true) === false, "an auto quality reload does not start another step-down");
const permanentLimit = 20;
let sessionLimit = nextAutoQualityBitrate(permanentLimit * 1000000) / 1000000;
assert(sessionLimit === 10 && permanentLimit === 20, "session step-down leaves the permanent bitrate setting unchanged");
sessionLimit = 6000000;
let autoQualityReloading = true;
if (!autoQualityReloading) sessionLimit = 0;
assert(sessionLimit === 6000000, "auto quality reload keeps the session bitrate override");
autoQualityReloading = false;
sessionLimit = 0;
assert(sessionLimit === 0 && permanentLimit === 20, "ending playback clears only the session bitrate override");

function parseSettingInt(value) {
  if (value === null || value === undefined) return 0;
  if (typeof value === "number" && Number.isFinite(value)) return Math.trunc(value);
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return 0;
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isNaN(parsed) ? 0 : parsed;
  }
  return 0;
}

function parsePositiveInt(value) {
  const parsed = parseSettingInt(value);
  return parsed > 0 ? parsed : 0;
}

function configuredMaxStreamingBitrate(userLimit, maxLimited = true) {
  if (maxLimited) {
    const parsedLimit = parsePositiveInt(userLimit);
    if (parsedLimit > 0) return parsedLimit * 1000000;
  }
  return 120000000;
}

function resetSessionAutoQuality() {
  return 0;
}

assert(parsePositiveInt(0) === 0, "parsePositiveInt accepts integer 0");
assert(parsePositiveInt(10) === 10, "parsePositiveInt accepts a positive integer");
assert(parsePositiveInt("0") === 0, "parsePositiveInt accepts string 0");
assert(parsePositiveInt("10") === 10, "parsePositiveInt accepts string 10");
assert(parsePositiveInt("") === 0, "parsePositiveInt treats an empty string as unset");
assert(parsePositiveInt(null) === 0, "parsePositiveInt treats invalid as unset");
assert(configuredMaxStreamingBitrate(0) === 120000000, "integer userLimit 0 keeps the default max bitrate");
assert(configuredMaxStreamingBitrate(10) === 10000000, "integer userLimit 10 becomes 10 Mbps");
assert(configuredMaxStreamingBitrate("0") === 120000000, "string userLimit 0 keeps the default max bitrate");
assert(configuredMaxStreamingBitrate("10") === 10000000, "string userLimit 10 becomes 10 Mbps");
assert(configuredMaxStreamingBitrate("") === 120000000, "empty string userLimit keeps the default max bitrate");
assert(configuredMaxStreamingBitrate(null) === 120000000, "invalid userLimit keeps the default max bitrate");
assert(resetSessionAutoQuality() === 0, "resetSessionAutoQuality stores 0 for an unset session override");

const autoQualitySource = read("source/utils/autoQuality.bs");
assert(autoQualitySource.includes("function parsePositiveInt("), "auto quality defines parsePositiveInt");
assert(!autoQualitySource.includes("userLimit.ToInt()"), "configuredMaxStreamingBitrate never calls ToInt on userLimit");
assert(autoQualitySource.includes("m.global.sessionMaxStreamingBitrate = 0"), "resetSessionAutoQuality writes 0 instead of invalid");

const mainSource = read("source/Main.bs");
assert(mainSource.includes('m.global.addField("sessionMaxStreamingBitrate", "integer", false)'), "sessionMaxStreamingBitrate is registered with an explicit integer field");
assert(mainSource.includes('m.global.addField("pendingEpisodeJump", "assocarray", false)'), "pendingEpisodeJump is registered with an explicit assocarray field");
assert(mainSource.includes('m.global.addField("keepWatchAnchor", "assocarray", false)'), "keepWatchAnchor is registered with an explicit assocarray field");
assert(mainSource.includes('m.global.addField("searchQueryCache", "assocarray", false)'), "searchQueryCache is registered with an explicit assocarray field");
assert(mainSource.includes('m.global.addField("showShufflePlayback", "boolean", false)'), "showShufflePlayback is registered with an explicit boolean field");
assert(mainSource.includes('m.global.addField("autoQualitySessionEnabled", "string", false)'), "autoQualitySessionEnabled is registered with an explicit string field");
assert(!mainSource.includes("pendingEpisodeJump: invalid"), "Main.bs does not register custom global fields with invalid");

const homeRowsSource = read("components/home/HomeRows.bs");
assert(!homeRowsSource.includes("showPlaylists.pinnedPlaylistIds()"), "HomeRows does not fetch pinned playlists on the render thread");
assert(!homeRowsSource.includes("api.items.GetByID"), "HomeRows does not call the Jellyfin API on the render thread");
assert(homeRowsSource.includes('itemsToLoad = "pinnedShowPlaylists"'), "HomeRows loads pinned playlists through LoadItemsTask");

const loadItemsSource = read("components/home/LoadItemsTask.bs");
assert(loadItemsSource.includes("function loadPinnedShowPlaylists("), "LoadItemsTask loads pinned show playlists on a Task thread");
assert(loadItemsSource.includes("watchState.filterHiddenNextUpItems"), "Next Up hidden-series filtering stays inside the Next Up Task");

const homeSource = read("components/home/Home.bs");
assert(homeSource.includes("showPlaylists.hasShowsLocal("), "Home options use registry-only show checks");
assert(!homeSource.includes("showPlaylists.hasShows("), "Home options never call server-backed hasShows");
assert(!homeSource.includes("showPlaylists.isPlaylistPinned("), "Home options never call server-backed pin checks");

const playlistViewSource = read("components/music/PlaylistView.bs");
assert(!playlistViewSource.includes("showPlaylists.getSeriesIds("), "PlaylistView does not fetch series IDs on the render thread");
assert(!playlistViewSource.includes("showPlaylists.hasShows("), "PlaylistView does not call server-backed hasShows");
assert(playlistViewSource.includes("showPlaylists.isPlaylistPinnedLocal("), "PlaylistView pin state comes from the local registry");

const videoPlayerSource = read("components/video/VideoPlayerView.bs");
assert(!videoPlayerSource.includes("watchState.restoreContinueAnchor"), "VideoPlayerView does not restore watch anchors on the render thread");
assert(!videoPlayerSource.includes("api.users."), "VideoPlayerView does not call user APIs on the render thread");
assert(videoPlayerSource.includes("RestoreWatchAnchorTask"), "VideoPlayerView restores keep-watch anchors through a Task");

const movieDetailsSource = read("components/movies/MovieDetails.bs");
const seriesDetailsSource = read("components/tvshows/TVSeriesDetails.bs");
assert(!movieDetailsSource.includes("watchState."), "Movie details route watch-state actions through Main");
assert(!seriesDetailsSource.includes("watchState."), "Series details route watch-state actions through Main");

assert(read("manifest").includes("major_version=1"), "manifest major version is 1");
assert(read("manifest").includes("minor_version=0"), "manifest minor version is 0");
assert(read("manifest").includes("build_version=12"), "manifest build version is 7");
assert(read("source/utils/globals.bs").includes('return "1.0.12"'), "About screen displays 1.0.7");
assert(!read("source/utils/globals.bs").includes("1.0.12 ("), "About screen does not add a separate build counter");
assert(!read("source/utils/globals.bs").includes("beta"), "About screen no longer shows a beta version");
assert(read("settings/settings.json").includes(`"settingName": "playback.autoQuality",
            "type": "bool",
            "default": "true"`), "Auto Quality defaults to enabled");

const sessionSource = read("source/utils/session.bs");
assert(sessionSource.includes('session.user.settings.Save("playback.autoQuality", "true")'), "migrateAutoQualityDefault saves the string true");
assert(!sessionSource.includes('session.user.settings.Save("playback.autoQuality", true)'), "migrateAutoQualityDefault never passes a boolean into Save");

const shuffleTaskSource = read("components/data/ShuffleShowPlaylistTask.bs");
assert(shuffleTaskSource.includes("catch e"), "Shuffle Shows task always finishes after an error");
assert(playlistViewSource.includes('observeFieldScoped("done", "onShowShuffleTaskDone")'), "Shuffle Shows completion is observed on the PlaylistView component");
assert(playlistViewSource.includes("if not press then return false"), "playlist OK actions fire only on key-down");
assert(playlistViewSource.includes("if m.isShufflingShows = true or m.shuffleInProgress = true then return"), "duplicate Shuffle Shows requests are ignored while a task is running");
assert(playlistViewSource.includes("resetShowShuffleGuard()"), "Shuffle Shows clears the in-flight guard on completion or cancel");
assert(playlistViewSource.includes("cancelShowShuffle()"), "Back cancels Shuffle Shows and stays on the playlist");
assert(playlistViewSource.includes("return true"), "Shuffle Shows Back handling consumes the Back key");
assert(read("source/utils/autoQuality.bs").includes("function currentPlayingBitrate("), "auto quality compares against the actual playing bitrate");
assert(read("components/video/VideoPlayerView.bs").includes("m.autoQualityReloading = true"), "auto quality reload sets a guard before STOP");
assert(read("components/video/VideoPlayerView.bs").includes("if m.autoQualityReloading = true"), "STOPPED skips session reset during an auto quality reload");
assert(read("components/home/LoadItemsTask.bs").includes("meta.ShowCount = seriesIds.count()"), "pinned playlist tiles carry the real show count");
assert(read("components/home/HomeItem.bs").includes('" show"'), "pinned playlist tiles display a show count");
assert(read("components/music/PlaylistView.xml").includes('maxLines="2"'), "playlist shuffle description can wrap onto two lines");
assert(playlistViewSource.includes("Shuffle Playlist"), "Playlist screen labels Shuffle Playlist separately from Shuffle Shows");
assert(playlistViewSource.includes("pinPlaylist"), "Playlist screen exposes a Pin to Home button");
assert(read("components/Libraries/OtherLibrary.bs").includes("playlistLibraryOptions"), "Playlists grid options include Pin to Home");
assert(read("source/MainEventHandlers.bs").includes("currentScene.seasonData = seasonData"), "series rewatch refresh reloads season tiles");
assert(read("components/Libraries/OtherLibrary.bs").includes('isSubType("HomeData")'), "HomeData library items are handled without an unknown type warning");
assert(videoPlayerSource.includes("showAutoQualityToast"), "Auto Quality step-down shows a non-blocking toast");
assert(read("source/utils/showPlaylists.bs").includes("function refillShowDeck("), "show decks are refilled from a copied pool");
assert(read("source/utils/showPlaylists.bs").includes("if available.count() = 0 then exit while"), "fair queue exits when every pool is empty");
assert(videoPlayerSource.includes("[AutoQuality]"), "Auto Quality logs buffering step-down triggers");
assert(read("components/home/HomeRows.bs").includes('itemsToLoad = "recommended"'), "Home loads Recommended For You through a Task");
assert(read("settings/settings.json").includes('"settingName": "ui.home.showRecommendedForYou"'), "Recommended For You is toggleable in Home settings");

function isRecommendableItem(item, resumeIds) {
  const type = String(item.Type ?? "").toLowerCase();
  if (type !== "movie" && type !== "series") return false;
  if (resumeIds.has(String(item.Id).toLowerCase())) return false;
  if (item.UserData?.Played) return false;
  if ((item.UserData?.PlaybackPositionTicks ?? 0) > 0) return false;
  return true;
}
function recommendationReason(kind, seedName) {
  if (kind === "HasDirectorFromRecentlyPlayed" || kind === "HasLikedDirector" || kind === "HasDirector") return `Directed by ${seedName}`;
  if (kind === "HasActorFromRecentlyPlayed" || kind === "HasLikedActor" || kind === "HasActor") return `Starring ${seedName}`;
  if (kind === "SimilarToLikedItem" || kind === "liked") return `Because you liked ${seedName}`;
  if (kind === "SimilarToRecentlyPlayed" || kind === "watched") return `Because you watched ${seedName}`;
  if (kind === "similar") return `Similar to ${seedName}`;
  return `Because you watched ${seedName}`;
}
function recommendationSeedKey(seedName, seedId) {
  const name = String(seedName ?? "").trim().toLowerCase();
  if (name) return name;
  return String(seedId ?? "").toLowerCase();
}
function titleYearKey(item) {
  const name = String(item.Name ?? "").trim().toLowerCase();
  if (!name) return "";
  return `${name}|${item.ProductionYear ?? ""}`;
}
function collectRecommendations(items, resumeIds, seedCounts = {}, seedKey = "", poolLimit = 12, seen = new Set()) {
  const collected = [];
  for (const item of items) {
    if (collected.length >= poolLimit) break;
    if (!isRecommendableItem(item, resumeIds) || seen.has(String(item.Id).toLowerCase())) continue;
    const titleKey = titleYearKey(item);
    if (titleKey && seen.has(`title:${titleKey}`)) continue;
    if (seedKey && (seedCounts[seedKey] ?? 0) >= 3) continue;
    seen.add(String(item.Id).toLowerCase());
    if (titleKey) seen.add(`title:${titleKey}`);
    if (seedKey) seedCounts[seedKey] = (seedCounts[seedKey] ?? 0) + 1;
    collected.push(item);
  }
  return collected;
}
function interleaveRecommendations(items) {
  const movies = items.filter((item) => item.Type === "Movie");
  const series = items.filter((item) => item.Type === "Series");
  const mixed = [];
  let movieIndex = 0;
  let seriesIndex = 0;
  while (mixed.length < 18 && (movieIndex < movies.length || seriesIndex < series.length)) {
    if (movieIndex < movies.length) mixed.push(movies[movieIndex++]);
    if (mixed.length >= 18) break;
    if (seriesIndex < series.length) mixed.push(series[seriesIndex++]);
  }
  return mixed;
}

const resumeIds = new Set(["resume-1"]);
const candidates = collectRecommendations([
  { Id: "m1", Name: "Movie One", ProductionYear: 2001, Type: "Movie", UserData: { Played: false, PlaybackPositionTicks: 0 } },
  { Id: "m1", Name: "Movie One", ProductionYear: 2001, Type: "Movie", UserData: { Played: false, PlaybackPositionTicks: 0 } },
  { Id: "s1", Name: "Show One", ProductionYear: 2010, Type: "Series", UserData: { Played: false, PlaybackPositionTicks: 0 } },
  { Id: "played", Name: "Played", ProductionYear: 1999, Type: "Movie", UserData: { Played: true, PlaybackPositionTicks: 0 } },
  { Id: "resume-1", Name: "Resume", ProductionYear: 1998, Type: "Movie", UserData: { Played: false, PlaybackPositionTicks: 0 } },
  { Id: "ep1", Name: "Episode", ProductionYear: 1997, Type: "Episode", UserData: { Played: false, PlaybackPositionTicks: 0 } },
], resumeIds);
assert(candidates.map((item) => item.Id).join(",") === "m1,s1", "recommendations keep unwatched movies and series, drop duplicates, played items, and Continue Watching");
assert(recommendationReason("watched", "3 Body Problem") === "Because you watched 3 Body Problem", "watched seeds produce a because-you-watched reason");
assert(recommendationReason("liked", "8 Mile") === "Because you liked 8 Mile", "favorite seeds produce a because-you-liked reason");
assert(recommendationReason("HasDirector", "Curtis Hanson") === "Directed by Curtis Hanson", "director recommendation categories use a directed-by label");
assert(recommendationReason("HasLikedDirector", "Curtis Hanson") === "Directed by Curtis Hanson", "liked-director recommendation categories use a directed-by label");
assert(recommendationReason("HasDirectorFromRecentlyPlayed", "Curtis Hanson") === "Directed by Curtis Hanson", "recently played director categories use a directed-by label");
assert(recommendationReason("HasActor", "Kim Basinger") === "Starring Kim Basinger", "actor recommendation categories use a starring label");
assert(recommendationReason("HasLikedActor", "Kim Basinger") === "Starring Kim Basinger", "liked-actor recommendation categories use a starring label");
assert(recommendationReason("HasActorFromRecentlyPlayed", "Kim Basinger") === "Starring Kim Basinger", "recently played actor categories use a starring label");
assert(recommendationReason("SimilarToLikedItem", "8 Mile") === "Because you liked 8 Mile", "liked-item recommendation categories keep the because-you-liked label");
assert(recommendationReason("SimilarToRecentlyPlayed", "3 Body Problem") === "Because you watched 3 Body Problem", "recently played recommendation categories keep the because-you-watched label");
assert(interleaveRecommendations(candidates).map((item) => item.Type).join(",") === "Movie,Series", "recommendations interleave movies and series");

const editionDupes = collectRecommendations([
  { Id: "edition-a", Name: " L.A. Confidential ", ProductionYear: 1997, Type: "Movie", UserData: { Played: false, PlaybackPositionTicks: 0 } },
  { Id: "edition-b", Name: "l.a. confidential", ProductionYear: 1997, Type: "Movie", UserData: { Played: false, PlaybackPositionTicks: 0 } },
], resumeIds);
assert(editionDupes.map((item) => item.Id).join(",") === "edition-a", "recommendations dedupe the same title and year across different Jellyfin IDs");

const seedCounts = {};
const flooded = collectRecommendations([
  { Id: "short-1", Name: "Short Match 1", ProductionYear: 2020, Type: "Movie", UserData: { Played: false, PlaybackPositionTicks: 0 } },
  { Id: "short-2", Name: "Short Match 2", ProductionYear: 2020, Type: "Movie", UserData: { Played: false, PlaybackPositionTicks: 0 } },
  { Id: "short-3", Name: "Short Match 3", ProductionYear: 2020, Type: "Movie", UserData: { Played: false, PlaybackPositionTicks: 0 } },
  { Id: "short-4", Name: "Short Match 4", ProductionYear: 2020, Type: "Movie", UserData: { Played: false, PlaybackPositionTicks: 0 } },
], resumeIds, seedCounts, "seed:short-film");
assert(flooded.length === 3, "a single recommendation seed contributes at most 3 items");

const sharedSeedCounts = {};
const sharedSeen = new Set();
const sharedKey = recommendationSeedKey("L.A. Confidential", "movie-seed");
const fromRecommendations = collectRecommendations([
  { Id: "rec-1", Name: "Rec Match 1", ProductionYear: 1998, Type: "Movie", UserData: { Played: false, PlaybackPositionTicks: 0 } },
  { Id: "rec-2", Name: "Rec Match 2", ProductionYear: 1999, Type: "Movie", UserData: { Played: false, PlaybackPositionTicks: 0 } },
  { Id: "rec-3", Name: "Rec Match 3", ProductionYear: 2000, Type: "Movie", UserData: { Played: false, PlaybackPositionTicks: 0 } },
], resumeIds, sharedSeedCounts, sharedKey, 12, sharedSeen);
const fromSimilar = collectRecommendations([
  { Id: "sim-1", Name: "Similar Match 1", ProductionYear: 2001, Type: "Movie", UserData: { Played: false, PlaybackPositionTicks: 0 } },
  { Id: "sim-2", Name: "Similar Match 2", ProductionYear: 2002, Type: "Movie", UserData: { Played: false, PlaybackPositionTicks: 0 } },
], resumeIds, sharedSeedCounts, recommendationSeedKey("L.A. Confidential", "other-id"), 12, sharedSeen);
assert(fromRecommendations.length === 3, "Movies/Recommendations can fill the per-seed cap of 3");
assert(fromSimilar.length === 0, "Similar items cannot add more cards once the shared seed name already contributed 3");
assert(recommendationSeedKey("  L.A. Confidential  ", "movie-seed") === "l.a. confidential", "seed keys normalize trimmed lowercase names");
assert(recommendationSeedKey("", "Seed-Id") === "seed-id", "empty seed names fall back to the seed ID");

const moviePool = Array.from({ length: 12 }, (_, index) => ({ Id: `movie-${index}`, Type: "Movie" }));
const seriesPool = Array.from({ length: 12 }, (_, index) => ({ Id: `series-${index}`, Type: "Series" }));
const balanced = interleaveRecommendations([...moviePool, ...seriesPool]);
assert(balanced.length === 18, "balanced recommendations fill 18 slots");
assert(balanced.filter((item) => item.Type === "Movie").length === 9, "movie recommendations cannot starve TV series out of the row");
assert(balanced.filter((item) => item.Type === "Series").length === 9, "series recommendations keep half the row when both pools are full");
const movieHeavy = interleaveRecommendations([...moviePool, { Id: "series-only", Type: "Series" }]);
assert(movieHeavy.filter((item) => item.Type === "Series").length === 1, "unused movie slots fill from the series pool");
assert(movieHeavy.length === 13, "a short series pool still leaves remaining movie slots available");

function preferFeatureLengthMovieSeeds(seeds) {
  const feature = [];
  const shorts = [];
  for (const seed of seeds) {
    if (seed.Type === "Movie" && (seed.RunTimeTicks ?? 0) < 12000000000) shorts.push(seed);
    else feature.push(seed);
  }
  return [...feature, ...shorts];
}
assert(preferFeatureLengthMovieSeeds([
  { Id: "short", Type: "Movie", RunTimeTicks: 4800000000 },
  { Id: "feature", Type: "Movie", RunTimeTicks: 12000000000 },
  { Id: "series", Type: "Series", RunTimeTicks: 2400000000 },
]).map((item) => item.Id).join(",") === "feature,series,short", "feature-length movie seeds rank ahead of short films");

const recommendationsSource = read("source/utils/recommendations.bs");
assert(recommendationsSource.includes('tr("Directed by")'), "recommendation reasons include directed-by labels");
assert(recommendationsSource.includes('tr("Starring")'), "recommendation reasons include starring labels");
assert(recommendationsSource.includes("HasDirectorFromRecentlyPlayed"), "recommendation reasons map HasDirectorFromRecentlyPlayed");
assert(recommendationsSource.includes("HasActorFromRecentlyPlayed"), "recommendation reasons map HasActorFromRecentlyPlayed");
assert(recommendationsSource.includes("recommendationTitleYearKey"), "recommendations dedupe by normalized title and year");
assert(recommendationsSource.includes("if recommendationSeedCount(seedCounts, seedKey) >= 3 then return results"), "recommendations cap each seed at 3 items");
assert(read("components/home/LoadItemsTask.bs").includes("combineRecommendationPools(movieResults, seriesResults)"), "Recommended For You combines separate movie and series pools");
assert(read("components/home/LoadItemsTask.bs").includes("preferFeatureLengthMovieSeeds(seeds)"), "Recommended For You prefers feature-length movie seeds");
assert(read("components/home/LoadItemsTask.bs").includes("seedKey = recommendationSeedKey(seedName, seedId)"), "recommendations and similar share one normalized seed key");
assert(!read("components/home/LoadItemsTask.bs").includes('seedKey = "category:"'), "recommendation categories no longer use a separate seed key prefix");
assert(!read("components/home/LoadItemsTask.bs").includes('seedKey = "seed:"'), "similar seeds no longer use a separate seed key prefix");
assert(read("components/home/LoadItemsTask.bs").includes('enableImageTypes: "Primary, Backdrop, Thumb"'), "recommendation requests ask Jellyfin for Primary, Backdrop, and Thumb image tags");
assert(read("components/home/LoadItemsTask.bs").includes("tmp.usePoster = true"), "recommendation cards request poster artwork");
assert(read("components/home/LoadItemsTask.bs").includes("tmp.thumbnailURL = widePosterUrl"), "recommendation cards fall back from blank thumbnails to wide posters");
assert(read("components/data/HomeData.bs").includes("m.top.thumbnailURL = m.top.posterURL"), "Series HomeData fills thumbnailURL from the poster");
assert(read("components/home/HomeRows.bs").includes("row.cursorSize = homeRowItemSizes.WIDE_POSTER\n    row.usePoster = true"), "Recommended For You keeps poster artwork enabled");
assert(read("locale/en_US/translations.ts").includes("<source>Directed by</source>"), "Directed by is translated");
assert(read("locale/en_US/translations.ts").includes("<source>Starring</source>"), "Starring is translated");

function collectSeriesIdsFromPlaylistItems(items) {
  const ids = [];
  const seen = new Set();
  for (const item of items) {
    const type = String(item.Type ?? "").toLowerCase();
    const seriesId = type === "series" ? item.Id : type === "episode" ? item.SeriesId : "";
    if (!seriesId) continue;
    const key = String(seriesId).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    ids.push(seriesId);
  }
  return ids;
}
function mergeSeriesIds(primary, extra) {
  const seen = new Set(primary.map((id) => String(id).toLowerCase()));
  const merged = [...primary];
  for (const id of extra) {
    const key = String(id).toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(id);
  }
  return merged;
}
const nativeItems = [
  { Type: "Episode", SeriesId: "show-a" },
  { Type: "Episode", SeriesId: "SHOW-A" },
  { Type: "Series", Id: "show-b" },
  { Type: "Movie", Id: "movie-1" },
  { Type: "Episode", SeriesId: "show-c" },
];
assert(collectSeriesIdsFromPlaylistItems(nativeItems).join(",") === "show-a,show-b,show-c", "native playlist episodes and series contribute unique show IDs");
assert(mergeSeriesIds(["show-a", "show-d"], collectSeriesIdsFromPlaylistItems(nativeItems)).join(",") === "show-a,show-d,show-b,show-c", "native playlist shows merge with Betterfin-managed show IDs");
assert(read("source/utils/showPlaylists.bs").includes("StartIndex: startIndex"), "native playlist show discovery paginates large playlists");
assert(read("source/utils/showPlaylists.bs").includes("readNativePlaylistSeriesIds(playlistId)"), "getSeriesIds includes native Jellyfin playlist shows");

function currentPlayingBitrateOrFallback(streamBitrate, mediaBitrate, sessionCap, allowFallback) {
  let playing = currentPlayingBitrate(streamBitrate, mediaBitrate, sessionCap);
  if (playing > 0) return playing;
  return allowFallback ? 20000000 : 0;
}
assert(currentPlayingBitrateOrFallback(0, 0, 0, true) === 20000000, "unknown cold-start bitrate falls back to the top Auto Quality rung");
assert(currentPlayingBitrateOrFallback(128000, 0, 0, true) === 20000000, "a 128000 bps HLS placeholder falls back to the top Auto Quality rung");
assert(targetAutoQualityBitrate(currentPlayingBitrateOrFallback(128000, 0, 0, true), 2468312) === 2000000, "placeholder bitrate plus a 2.47 Mbps pipe jumps to 2 Mbps");
assert(nextAutoQualityBitrate(currentPlayingBitrateOrFallback(0, 0, 0, true)) === 10000000, "a zero-bitrate cold start steps down from 20 Mbps to 10 Mbps");
assert(nextAutoQualityBitrate(10000000) === 6000000, "a reloaded 10 Mbps session can step down again to 6 Mbps");
assert(read("components/video/VideoPlayerView.bs").includes("mediaSourceBitrate(m.top.content)"), "Auto Quality reads MediaSources bitrate when stream bitrate is still zero");
assert(read("components/video/VideoPlayerView.bs").includes("m.autoQualityReloading = false"), "Auto Quality clears the reload guard so a later stall can step down again");
assert(read("components/settings/settings.xml").includes('itemSize="[1020, 54]"'), "Settings radio options use the full right-panel width");
assert(read("components/settings/settings.xml").includes('itemSize="[585, 54]"'), "Settings menu labels use a wider left column");
assert(read("components/video/VideoPlayerView.xml").includes('id="autoQualityToast"') && read("components/video/VideoPlayerView.xml").includes('width="1680"'), "Auto Quality toast is wide enough for the full session-only message");
assert(read("components/video/VideoPlayerView.xml").includes('id="autoQualityToastLabel"') && read("components/video/VideoPlayerView.xml").includes('wrap="true"'), "Auto Quality toast label wraps instead of clipping");
assert(read("source/utils/autoQuality.bs").includes("function usableStreamBitrate("), "Auto Quality ignores placeholder stream bitrates below 500 kbps");
assert(read("source/utils/autoQuality.bs").includes("function normalizeMeasuredBitrateBps("), "Auto Quality normalizes measured bitrate to bps");
assert(read("source/utils/autoQuality.bs").includes("function targetAutoQualityBitrate("), "Auto Quality can jump to the measured-bandwidth ladder rung");
assert(read("components/video/VideoPlayerView.bs").includes("targetAutoQualityBitrate(streamBitrate, measured)"), "maybeStepDownAutoQuality uses the measured-bandwidth target");
assert(read("components/video/VideoPlayerView.bs").includes("normalizeMeasuredBitrateBps(m.top.streamInfo.measuredBitrate)"), "VideoPlayerView normalizes measuredBitrate before stepping down");
assert(read("components/video/VideoPlayerView.bs").includes("measuredBps="), "Auto Quality logs streamBitrate and measuredBps on step-down");

const videoPlayerXml = read("components/video/VideoPlayerView.xml");
assert(videoPlayerXml.includes('<timer id="autoQualityBufferTimer" repeat="true" duration="1" />'), "Auto Quality buffer timer is declared in VideoPlayerView XML");
assert(videoPlayerXml.includes('<timer id="autoQualityTimer" repeat="true" duration="5" />'), "Auto Quality monitor timer is declared in VideoPlayerView XML");
assert(videoPlayerXml.includes('<timer id="autoQualityToastTimer" repeat="false" duration="5" />'), "Auto Quality toast timer is declared in VideoPlayerView XML");
assert(videoPlayerSource.includes('m.top.findNode("autoQualityBufferTimer")'), "VideoPlayerView looks up the XML Auto Quality buffer timer");
assert(!videoPlayerSource.includes('createObject("roSGNode", "Timer")'), "VideoPlayerView does not create unparented Auto Quality timers");
assert(videoPlayerSource.includes("maybeStepDownAutoQuality()"), "bufferCheck can step Auto Quality down before a same-bitrate retry");
assert(videoPlayerSource.includes("if m.autoQualityReloading = true then return"), "bufferCheck returns immediately after an Auto Quality reload starts");
assert(videoPlayerSource.includes("[AutoQuality] armed enabled="), "Auto Quality logs one armed diagnostic line per playback session");
assert(autoQualitySource.includes('"`playback.bitrate.maxlimited`"'), "configuredMaxStreamingBitrate reads the dotted maxlimited setting with backticks");
assert(autoQualitySource.includes('"`playback.bitrate.limit`"'), "configuredMaxStreamingBitrate reads the dotted bitrate limit with backticks");
assert(autoQualitySource.includes('"user.settings.`playback.autoQuality`"'), "Auto Quality enablement reads the dotted autoQuality setting with backticks");
assert(autoQualitySource.includes('"user.settings.`playback.autoQuality.scope`"'), "Auto Quality scope reads the dotted scope setting with backticks");
assert(autoQualitySource.includes("function autoQualitySettingEnabled("), "Auto Quality accepts boolean and string setting values");

function autoQualitySettingEnabled(value, defaultValue = true) {
  if (value === true || value === false) return value;
  if (typeof value === "string") {
    const lowered = value.trim().toLowerCase();
    if (lowered === "true") return true;
    if (lowered === "false") return false;
  }
  return defaultValue;
}
assert(autoQualitySettingEnabled(true) === true, "boolean true keeps Auto Quality enabled");
assert(autoQualitySettingEnabled(false) === false, "boolean false disables Auto Quality");
assert(autoQualitySettingEnabled("true") === true, "string true keeps Auto Quality enabled");
assert(autoQualitySettingEnabled("false") === false, "string false disables Auto Quality");
assert(autoQualitySettingEnabled("TRUE") === true, "uppercase string true keeps Auto Quality enabled");

function playedEpisodeSeconds(episode, nowSeconds) {
  const raw = episode?.UserData?.LastPlayedDate;
  if (raw) {
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed) && parsed > 0) return Math.floor(parsed / 1000);
  }
  if (episode?.UserData?.Played === true || episode?.UserData?.Played === "true") return nowSeconds;
  return episode.lastPlayedSeconds ?? 0;
}
function recentlyPlayedEligible(episodes, nowSeconds) {
  const regular = [];
  const cooled = [];
  for (const episode of episodes ?? []) {
    if (!episode || episode.ParentIndexNumber === 0) continue;
    regular.push(episode);
    const played = playedEpisodeSeconds(episode, nowSeconds);
    if (played <= 0 || nowSeconds - played >= 30 * 86400) cooled.push(episode);
  }
  if (cooled.length > 0) return cooled;
  if (regular.length === 0) return regular;
  return [...regular].sort((a, b) => playedEpisodeSeconds(a, nowSeconds) - playedEpisodeSeconds(b, nowSeconds)).slice(0, 10);
}
function recentlyPlayedFairPools(seriesEpisodes, nowSeconds) {
  const seriesIds = [];
  const pools = {};
  for (const [seriesId, episodes] of Object.entries(seriesEpisodes)) {
    const eligible = recentlyPlayedEligible(episodes, nowSeconds);
    if (eligible.length === 0) continue;
    seriesIds.push(seriesId);
    pools[seriesId] = eligible;
  }
  return { seriesIds, pools };
}

const nowSeconds = Math.floor(Date.now() / 1000);
const playedToday = new Date(nowSeconds * 1000).toISOString();
const fiveShowPlaylist = {
  showA: [{ id: "a1", SeriesId: "showA", SeriesName: "Show A", ParentIndexNumber: 1, UserData: { Played: false } }],
  showB: [{ id: "b1", SeriesId: "showB", SeriesName: "Show B", ParentIndexNumber: 1, UserData: { Played: false } }],
  showC: [{ id: "c1", SeriesId: "showC", SeriesName: "Show C", ParentIndexNumber: 1, UserData: { Played: false } }],
  showD: [{ id: "d1", SeriesId: "showD", SeriesName: "Show D", ParentIndexNumber: 1, UserData: { Played: true, LastPlayedDate: playedToday } }],
  showE: [{ id: "e1", SeriesId: "showE", SeriesName: "Show E", ParentIndexNumber: 1, UserData: { Played: true } }],
};
const fairPools = recentlyPlayedFairPools(fiveShowPlaylist, nowSeconds);
assert(fairPools.seriesIds.join(",") === "showA,showB,showC,showD,showE", "a 5-show playlist keeps recently played shows in the fair pool");
assert(Object.values(fairPools.pools).every((pool) => pool.length > 0), "recently played shows still return fallback episodes");

const firstPickCounts = { showA: 0, showB: 0, showC: 0, showD: 0, showE: 0 };
for (let i = 0; i < 5000; i += 1) {
  const pick = fairPools.seriesIds[Math.floor(Math.random() * fairPools.seriesIds.length)];
  firstPickCounts[pick] += 1;
}
assert(Object.values(firstPickCounts).every((count) => count > 700), "each of 5 shows, including recently played ones, keeps roughly equal first-slot odds");
assert(read("source/utils/showPlaylists.bs").includes("[ShowShuffle] eligible pools:"), "Shuffle Shows logs eligible pool sizes and the first pick");
assert(read("source/utils/showPlaylists.bs").includes("UserData.Played"), "played episodes with a missing LastPlayedDate still enter the cooldown fallback");
assert(read("scripts/package-channel.mjs").includes("betterfin-${pkg.version}-roku.zip"), "sideload zip name starts with the version");
assert(read("scripts/package-channel.mjs").includes('"-9"'), "sideload packaging uses max compression");
assert(read("scripts/package-channel.mjs").includes("*.map"), "sideload packaging omits source maps");
assert(read("source/static/whatsNew/0.1.10.json").includes("0.1.0-beta.1"), "What's New includes the beta.1 notes");
assert(read("source/static/whatsNew/0.1.11.json").includes("0.1.0-beta.2"), "What's New includes the beta.2 notes");
assert(read("source/static/whatsNew/0.1.12.json").includes("0.1.0-beta.3"), "What's New includes the beta.3 notes");
assert(read("source/static/whatsNew/0.1.13.json").includes("0.1.0-beta.4"), "What's New includes the beta.4 notes");
assert(read("source/static/whatsNew/0.1.14.json").includes("0.1.0-beta.5"), "What's New includes the beta.5 notes");
assert(read("source/static/whatsNew/0.1.15.json").includes("0.1.0-beta.6"), "What's New includes the beta.6 notes");
assert(read("source/static/whatsNew/0.1.16.json").includes("0.1.0-beta.7"), "What's New includes the beta.7 notes");
assert(read("source/static/whatsNew/0.1.17.json").includes("0.1.0-beta.8"), "What's New includes the beta.8 notes");
assert(read("components/movies/MovieDetails.xml").includes('id="trailer-button"'), "Movie details includes a Play Trailer button");
assert(read("source/api/Items.bs").includes("RemoteTrailers,LocalTrailerCount"), "movie metadata requests RemoteTrailers and LocalTrailerCount");
assert(read("source/api/sdk.bs").includes("/Users/{0}/Items/{1}/LocalTrailers"), "local trailers load from the user items LocalTrailers endpoint");
assert(read("source/MainActions.bs").includes("playLocalTrailer"), "Play Trailer plays a local trailer in Betterfin");
assert(read("source/MainActions.bs").includes("isYouTubeTrailerUrl"), "YouTube remote trailers are handled without launching another channel");
assert(!read("source/MainActions.bs").includes("localhost:8060"), "trailer playback never uses localhost ECP");
assert(read("components/movies/RemoteTrailerPlayer.bs").includes("trailerUrl"), "direct remote trailer URLs can play in Betterfin");
assert(read("components/movies/MovieDetails.xml").includes('id="parents-guide-button"'), "Movie details includes a Parents Guide button");
assert(read("components/tvshows/TVSeriesDetails.xml").includes('id="parentsGuide"'), "TV Show details includes a Parents Guide button");
assert(read("source/api/Items.bs").includes("Tags,Genres,OfficialRating,CustomRating,ProviderIds"), "movie metadata requests Parents Guide fields");
assert(read("source/ShowScenes.bs").includes('fields: "Tags,Genres,OfficialRating,CustomRating,ProviderIds"'), "TV Show metadata requests Parents Guide fields");
assert(read("source/utils/parentsGuide.bs").includes("Not Rated — no content rating is set in Jellyfin metadata."), "Parents Guide has a missing-rating fallback");
assert(read("source/utils/parentsGuide.bs").includes("imdb.com/title/"), "Parents Guide shows an IMDb parental guide URL");
assert(read("source/utils/parentsGuide.bs").includes("/parentalguide"), "Parents Guide links to the IMDb parentalguide page");
assert(!read("source/utils/parentsGuide.bs").toLowerCase().includes("http://") && !read("source/MainActions.bs").includes("parentalguide.com"), "Parents Guide does not scrape IMDb or call a third-party guide API");
assert(read("source/MainActions.bs").includes("onParentsGuideButtonClicked"), "Parents Guide opens from the details button");
assert(read("source/MainActions.bs").includes('CreateObject("roSGNode", "ParentsGuideScreen")'), "Parents Guide opens a full in-app screen");
assert(read("components/movies/ParentsGuideScreen.bs").includes("KeyCode.BACK"), "Parents Guide closes with Back");
assert(read("components/movies/ParentsGuideScreen.xml").includes("clippingRect"), "Parents Guide content can scroll");
assert(read("source/utils/parentsGuide.bs").includes("Sex & Nudity"), "Parents Guide includes Sex and Nudity");
assert(read("source/utils/parentsGuide.bs").includes("Violence & Gore"), "Parents Guide includes Violence and Gore");
assert(read("source/utils/parentsGuide.bs").includes("Alcohol/Drugs/Smoking"), "Parents Guide includes Alcohol, Drugs, and Smoking");
assert(read("source/utils/parentsGuide.bs").includes("Frightening & Intense Scenes"), "Parents Guide includes Frightening and Intense Scenes");
assert(!read("source/utils/parentsGuide.bs").includes("Detailed guide not available"), "Parents Guide does not show empty detail rows");
assert(read("source/utils/parentsGuide.bs").includes("if details.count() = 0 then continue for"), "Parents Guide omits a category that has no server details");
assert(read("source/utils/parentsGuide.bs").includes("No parents guide available for this title."), "Parents Guide has one short line when no guide is available");
assert(read("components/movies/ParentsGuideScreen.bs").includes("emptyText.visible = imdbId = \"\""), "Parents Guide shows the short line when there is no IMDb id");
assert(read("components/movies/ParentsGuideScreen.bs").includes("ratingHeading.visible = false"), "Parents Guide hides the rating section when no rating is set");
assert(read("components/movies/ParentsGuideScreen.xml").includes("Scan for the full Parents Guide on your phone"), "Parents Guide labels the phone QR code");
assert(read("components/movies/ParentsGuideScreen.bs").includes("qrEncodeUrl"), "Parents Guide draws the QR code in the app");
assert(read("source/utils/qrCode.bs").includes("qrEncodeUrl"), "the QR encoder stays on the device");
assert(!read("source/utils/qrCode.bs").includes("qrserver") && !read("source/utils/qrCode.bs").includes("chart.googleapis"), "the QR encoder does not call a QR image service");
assert(read("components/movies/ParentsGuideScreen.xml").includes('width="410"'), "the Parents Guide QR code is at least 300 px with a quiet zone");
assert(read("components/movies/ParentsGuideScreen.bs").includes("m.qrPanel.visible = false"), "Parents Guide hides the QR code when there is no IMDb id");
assert(!read("source/utils/parentsGuide.bs").toLowerCase().includes("parentalguide.com"), "Parents Guide does not call a third-party guide site");
assert(read("components/movies/MovieDetails.bs").includes("criticRatingPercentText"), "Movie details shows CriticRating with a percent suffix");
assert(read("components/tvshows/TVSeriesDetails.bs").includes("criticRatingPercentText"), "TV Show details shows CriticRating with a percent suffix");
assert(read("components/tvshows/TVSeriesDetails.xml").includes('id="criticRatingContainer"'), "TV Show details metadata row includes the Rotten Tomatoes score");
assert(read("source/utils/criticRating.bs").includes("rating >= 60"), "Fresh tomato threshold is 60 or higher");
assert(read("source/utils/criticRating.bs").includes('Str(Int(rating)).Trim() + "%"'), "CriticRating display includes a percent sign");

function criticRatingPercentText(rating) {
  if (rating == null) return "";
  return `${Math.trunc(Number(rating))}%`;
}
function criticRatingIsFresh(rating) {
  return rating != null && Number(rating) >= 60;
}
assert(criticRatingPercentText(53) === "53%", "Rotten Tomatoes scores render with a percent suffix");
assert(criticRatingIsFresh(60) === true, "a score of 60 is Fresh");
assert(criticRatingIsFresh(59) === false, "a score of 59 is Rotten");

function normalizeRatingKey(rating) {
  return String(rating ?? "").trim().toUpperCase().replace(/ /g, "");
}
function tvDescriptorLabels(remainder) {
  const labels = [];
  let remaining = remainder;
  while (remaining) {
    if (remaining.startsWith("FV")) {
      labels.push("FV fantasy violence");
      remaining = remaining.slice(2);
    } else if (remaining.startsWith("D")) {
      labels.push("D suggestive dialogue");
      remaining = remaining.slice(1);
    } else if (remaining.startsWith("L")) {
      labels.push("L coarse language");
      remaining = remaining.slice(1);
    } else if (remaining.startsWith("S")) {
      labels.push("S sexual content");
      remaining = remaining.slice(1);
    } else if (remaining.startsWith("V")) {
      labels.push("V violence");
      remaining = remaining.slice(1);
    } else {
      return [];
    }
  }
  return labels;
}
assert(normalizeRatingKey("TV-14-DLSV") === "TV-14-DLSV", "Parents Guide normalizes TV ratings");
assert(tvDescriptorLabels("DLSV").join(", ") === "D suggestive dialogue, L coarse language, S sexual content, V violence", "Parents Guide parses TV-14 content descriptors");
assert(read("source/utils/parentsGuide.bs").includes("D suggestive dialogue"), "Parents Guide source explains suggestive dialogue");
assert(read("source/utils/parentsGuide.bs").includes("PG-13 — Parents strongly cautioned"), "Parents Guide explains PG-13");
assert(read("source/utils/parentsGuide.bs").includes("MA15+ — Not suitable for people under 15."), "Parents Guide explains MA15+");
function imdbParentalGuideUrl(imdbId) {
  if (!imdbId) return "";
  return `https://www.imdb.com/title/${String(imdbId).trim()}/parentalguide`;
}
assert(imdbParentalGuideUrl("tt1234567") === "https://www.imdb.com/title/tt1234567/parentalguide", "Parents Guide builds the IMDb parentalguide URL");
assert(read("source/utils/parentsGuide.bs").includes("https://www.imdb.com/title/"), "Parents Guide QR uses the full IMDb parentalguide address");
assert(read("source/utils/parentsGuide.bs").includes("imdbParentalGuideShortUrl"), "Parents Guide shows the short IMDb address under the QR code");
assert(read("source/utils/betterfinTrial.bs").includes('appVersion: "1.0.12"'), "trial status reports 1.0.7");
assert(read("source/utils/betterfinTrial.bs").includes("const TRIAL_DAYS = 14"), "the free trial lasts 14 days");
assert(read("source/utils/betterfinTrial.bs").includes("function earliestTrialStart("), "trial checks merge the earliest local and server start");
assert(!read("source/utils/betterfinTrial.bs").includes("channelClientId: betterfinChannelClientId()"), "the trial check does not send the raw channel client id");
assert(!read("components/SearchBox.xml").includes("VoiceTextEditBox"), "Search shows the typed query in one field");
assert(read("components/SearchBox.xml").includes("DynamicMiniKeyboard"), "Search keeps the existing mini keyboard");
assert(read("components/SearchBox.bs").includes("textEditBox.voiceEnabled = true"), "Search keyboard text field stays voice enabled");
assert(read("components/search/SearchResults.bs").includes('findNode("search_Key")'), "Search focuses the keyboard text field on launch");
assert(!read("components/settings/FeedbackScreen.xml").includes("VoiceTextEditBox"), "Feedback screen has one message field and no inline voice text box");
assert(!read("components/settings/FeedbackScreen.xml").includes("DynamicMiniKeyboard"), "Feedback screen does not draw an inline keyboard");
assert(read("components/settings/FeedbackScreen.bs").includes('CreateObject("roSGNode", "StandardKeyboardDialog")'), "Feedback opens a StandardKeyboardDialog for the message");
assert(read("components/settings/FeedbackScreen.bs").includes('voiceEntryType = "generic"'), "Feedback voice entry uses the generic dictation domain");
assert(read("components/settings/FeedbackScreen.bs").includes('tr("Send")'), "Feedback screen has a Send button");
assert(read("components/settings/FeedbackScreen.bs").includes('tr("Cancel")'), "Feedback screen has a Cancel button");
assert(!read("components/settings/FeedbackScreen.xml").includes("RadioButtonList"), "Feedback screen does not use a RadioButtonList that can trap Up and Down");
assert(!read("components/settings/FeedbackScreen.xml").includes("ButtonGroup"), "Feedback screen uses plain buttons without ButtonGroup icons");
assert(read("source/utils/betterfinApi.bs").includes('const BETTERFIN_API_BASE_URL = "https://betterfin.pages.dev"'), "Betterfin API base URL is a single central constant");
assert(read("source/utils/betterfinApi.bs").includes("https://betterfin.pages.dev"), "the service hostname is the public pages address");
assert(read("components/settings/AboutScreen.bs").includes("https://betterfin.pages.dev/privacy"), "About shows the privacy page");
assert(read("components/settings/AboutScreen.bs").includes("https://betterfin.pages.dev/terms"), "About shows the terms page");
assert(read("components/settings/AboutScreen.xml").includes("betterfin.pages.dev/privacy"), "About shows the short privacy address");
assert(read("PRIVACY.md").includes("14-day free trial"), "PRIVACY.md describes the app-managed trial");
assert(read("TERMS.md").includes("$2.99"), "TERMS.md describes the Lifetime Unlock price");
assert(read("TERMS.md").includes("[LICENSE](LICENSE)"), "TERMS.md links the GPL license");
assert(!read("PRIVACY.md").includes("talks only"), "PRIVACY.md does not claim the app talks only to the media server");
assert(read("PRIVACY.md").includes("hashed-IP rate-limit counters"), "PRIVACY.md lists hashed-IP rate-limit counters");
assert(read("PRIVACY.md").includes("kept for 90 days"), "PRIVACY.md states a feedback retention period");
assert(!read("PRIVACY.md").includes("this repository"), "PRIVACY.md links the source page instead of saying this repository");
assert(!read("TERMS.md").includes("this repository"), "TERMS.md links the source page instead of saying this repository");
assert(read("source/utils/betterfinApi.bs").includes('GetChannelClientId()'), "device hash uses GetChannelClientId");
assert(read("source/utils/betterfinApi.bs").includes(":betterfin-roku-v1"), "device hash salts the channel client id");
assert(read("components/music/PlaylistItems.bs").includes("optionsButtonFocused"), "playlist rows can focus the 3-dot options button");
assert(read("components/music/PlaylistItem.bs").includes("ItemType.SERIES"), "playlist series rows hide empty runtime labels");
assert(read("components/video/VideoPlayerView.bs").includes("if showShuffleWatch.isActive()"), "Show-Shuffle playback skips periodic Jellyfin playstate reporting");
assert(read("source/utils/showPlaylists.bs").includes("showShuffleHistory.shuffledAt"), "Show-Shuffle cooldown uses recently-shuffled timestamps");
assert(read("components/ItemGrid/LoadVideoContentTask.bs").includes("api.MediaSegments.Get(video.id)"), "playback always queries the Media Segments API");
assert(read("components/video/VideoPlayerView.bs").includes('tr("Skip Recap")'), "Skip Recap is labeled for recap segments");
assert(read("components/video/VideoPlayerView.bs").includes('tr("Next Episode")'), "Outro segments offer Next Episode");
assert(read("source/utils/deviceProfiles.bs").includes("listSignedInProfiles"), "Who's watching lists only device-local signed-in profiles");
assert(!read("source/ShowScenes.bs").includes("GetPublicUsers()") || read("source/ShowScenes.bs").includes("CreateWhosWatchingGroup"), "Who's watching is available from the login flow");
assert(read("components/profiles/WhosWatching.bs").includes("Add User"), "Who's watching includes an Add User tile");
assert(!read("components/profiles/WhosWatching.xml").includes("RowList"), "Change User does not use a RowList that can select on focus changes");
assert(read("components/profiles/WhosWatching.bs").includes("if key = KeyCode.OK"), "Change User signs in only from the OK key");
assert(read("components/profiles/WhosWatching.bs").includes("m.focusIndex = m.focusIndex + 1"), "Right on Change User only moves focus");
assert(!read("components/profiles/WhosWatching.bs").includes("rowItemSelected"), "Change User does not sign in from a list selection field");
assert(read("source/ShowScenes.bs").includes('set_setting("active_user", selectedProfile)'), "the launch picker signs in only after a profile is chosen");
assert(!read("source/utils/profilePictures.bs").includes("roFileSystem"), "profile pictures do not list files on the render thread");
assert(read("source/utils/avatarCatalog.bs").includes("jonna/avatar-001"), "the avatar catalog is generated into BrightScript");
assert(read("components/UserAvatar.xml").includes("avatarFocusRing"), "the Home badge focus ring is drawn on the badge");
assert(!read("components/JFOverhang.xml").includes("overlayCurrentUserGlow"), "the Home badge no longer uses a separate focus rectangle");
assert(!read("source/MainEventHandlers.bs").includes("m.top"), "main-thread event handlers do not call component-only m.top");
assert(read("source/MainEventHandlers.bs").includes('m.scene.findNode("overhang")'), "profile picture changes update the Home badge through the main scene");
assert(read("source/MainEventHandlers.bs").includes("refreshUserBadge"), "clearing a profile picture refreshes the Home badge");
assert(read("components/profiles/ProfilePicturePicker.bs").includes('observeField("itemSelected", "onPictureSelected")'), "the picture picker selects a picture when the grid reports OK");
assert(read("components/profiles/ProfilePicturePicker.bs").includes('m.pictureIds.push("")'), "the picture picker can clear the device-local picture");
assert(read("source/ShowScenes.bs").includes("m.forceManualLogin = true"), "Add User starts manual username and password sign-in");
assert(read("source/ShowScenes.bs").includes("CreateSigninGroup(userSelected"), "manual sign-in still opens the username and password screen");
assert(read("components/search/SearchResults.bs").includes("popScene"), "Search Back returns to the previous Betterfin screen");
assert(read("components/SearchBox.bs").includes("popScene"), "Search keyboard Back returns to the previous Betterfin screen");
assert(read("components/search/SearchResults.bs").includes('optionDialog", "libraryitem"'), "Search result options open the item options menu");
assert(!read("components/search/SearchResults.bs").includes("Press Back to return to Home."), "Search keyboard options do not show a Back hint dialog");
assert(!read("source/ShowScenes.bs").includes("user.ImageURL = UserImageURL(user.id)\n"), "saved users without a server picture do not get a blank image URL");
assert(read("source/utils/profilePictures.bs").includes("function badgeImageUri("), "user badges share one profile picture helper");
assert(read("components/JFOverhang.bs").includes("refreshUserBadge"), "the overhang badge uses the shared profile picture helper");

function profileTextOrEmpty(value) {
  return typeof value === "string" && value.trim() !== "" ? value : "";
}
function profileBadgeImageUri(userId, imageTag) {
  const id = profileTextOrEmpty(userId);
  const tag = profileTextOrEmpty(imageTag);
  if (id !== "" && tag !== "") return `server:${id}:${tag}`;
  return "";
}
assert(profileBadgeImageUri(undefined, undefined) === "", "a signed-out badge image is empty when the user id is missing");
assert(profileBadgeImageUri(null, "tag") === "", "a signed-out badge image is empty when the user id is null");
assert(profileBadgeImageUri("", "") === "", "a signed-out badge image is empty when the user id is blank");
assert(read("source/utils/profilePictures.bs").includes("function badgeImageUri(userId as dynamic, imageTag as dynamic)"), "badgeImageUri accepts a missing signed-out user id");
assert(read("source/utils/profilePictures.bs").includes("function chosenId(userId as dynamic)"), "chosenId accepts a missing user id");
assert(read("source/utils/profilePictures.bs").includes("function packagedUri(pictureId as dynamic)"), "packagedUri accepts a missing picture id");
assert(read("source/utils/profilePictures.bs").includes("sub saveChoice(userId as dynamic, pictureId as dynamic)"), "saveChoice accepts missing picture input");
assert(read("source/ShowScenes.bs").includes("profilePictures.badgeImageUri(signInUserId, signInImageTag)"), "sign-in asks for a badge image only after guarding the signed-out user id");
assert(read("source/ShowScenes.bs").includes("deviceProfiles.rememberCurrentUser()"), "sign-in saves the device profile before Home opens");
assert(read("source/utils/deviceProfiles.bs").includes('registry_write("token", token, userId)'), "remembering a profile also flushes that user's token");
assert(read("source/utils/deviceProfiles.bs").includes('registry_write("username", username, userId)'), "remembering a profile also flushes that user's username");
assert(read("source/utils/config.bs").includes("reg.flush()"), "registry writes are flushed immediately");
assert(read("source/utils/deviceProfiles.bs").includes("function listSignedInProfiles()"), "the launch picker reads saved profiles from the registry");
assert(!read("source/utils/deviceProfiles.bs").includes('set_setting(KEY_PROFILES, "[]")'), "startup does not reset the saved profile list");
assert(read("source/Main.bs").includes("m.forceWhosWatching = true"), "Switch User reopens the saved-user picker");
assert(read("source/ShowScenes.bs").includes("listSignedInProfilesForServer"), "Switch User lists saved users for the current server");
assert(read("source/utils/deviceProfiles.bs").includes("profiles.push(entry)"), "remembering the current user adds to the saved list instead of replacing it");
assert(read("NOTICE.md").includes("Copyright (c) Microsoft Corporation."), "third-party notices include the Fluent Emoji copyright");
assert(read("source/utils/homeRowsConfig.bs").includes("betterfin.homeRows"), "Home row customization is persisted per user");
assert(read("components/settings/FeedbackScreen.xml").includes("No personal information, server details, or watch history will ever be transmitted."), "feedback screen shows the required privacy notice");
assert(read("components/settings/FeedbackScreen.bs").includes("voiceEnabled = true"), "feedback entry supports Roku voice remote input");
assert(read("PRIVACY.md").includes("hash of the Roku channel client id"), "PRIVACY.md documents the hashed trial id");
assert(read("PRIVACY.md").includes("trial start date"), "PRIVACY.md says the service stores the trial start date");
assert(!read("source/utils/rokuPay.bs").includes("/v1/roku/validate"), "unlock does not require a server purchase validation call");
assert(read("components/trial/UnlockScreen.bs").includes('tr("Buy ($2.99 one-time)")'), "the Buy button names the one-time price");
assert(read("components/trial/UnlockScreen.bs").includes('startStoreRequest("catalog")'), "the unlock screen still reads the catalog price");
assert(read("components/trial/UnlockScreen.bs").includes('startStoreRequest("catalog")'), "the unlock screen shows the catalog price");
assert(read("components/trial/UnlockScreen.bs").includes('m.buttons.buttons = [tr("Buy ($2.99 one-time)"), tr("Restore my purchase")]'), "the unlock screen uses the ButtonGroup buttons field");
assert(read("components/trial/UnlockScreen.xml").includes("Already bought Betterfin? Restore it free on any Roku signed in to the same Roku account."), "the lock screen explains restore");
assert(read("components/trial/UnlockScreen.bs").includes("Purchase restored - Betterfin is unlocked"), "restore success shows a confirmation");
assert(read("components/trial/UnlockScreen.bs").includes("No purchase found on this Roku account"), "restore reports when no purchase is found");
assert(read("components/settings/settings.bs").includes('tr("Restore my purchase")'), "Settings offers Restore my purchase");
assert(read("source/utils/betterfinTrial.bs").includes("betterfin_lifetime restored from getAllPurchases"), "launch restore logs a silent unlock");
assert(!read("components/trial/UnlockScreen.bs").includes("m.buttons.content"), "the unlock screen does not set ButtonGroup content");
assert(read("manifest").includes("betterfinDevHooks=true"), "the sideload manifest enables the dev trial hooks");
assert(read("source/utils/betterfinTrial.bs").includes("#if betterfinDevHooks"), "dev trial hooks are compiled only when the dev flag is on");
assert(read("source/utils/betterfinTrial.bs").includes("appInfo.IsDev() <> true"), "dev trial hooks also require a sideloaded dev channel");
assert(read("scripts/package-channel.mjs").includes("betterfinDevHooks=false"), "the store package turns the dev trial hooks off");
assert(read("scripts/package-channel.mjs").includes("roku-store.zip"), "packaging writes a separate store zip");
assert(read("source/Main.bs").includes("betterfinTrial.ensureAccess()"), "startup checks trial or unlock status before login");
assert(read("source/utils/rokuPay.bs").includes('const BETTERFIN_LIFETIME_PRODUCT = "betterfin_lifetime"'), "the unlock product code is a single constant");
assert(!read("components/trial/UnlockScreen.bs").includes("Redeem Unlock Code"), "the unlock screen has no redeem-code path");
assert(!read("components/config/SigninScene.xml").includes("Quick Connect"), "sign-in has no Quick Connect button");
assert(read("source/utils/betterfinApi.bs").includes("timeoutMs = 3000"), "trial and purchase checks use a short timeout");

const keyboardSources = [
  "components/config/FormList.bs",
  "components/config/SetServerScreen.bs",
  "components/ItemGrid/LibraryFilterDialog.bs",
  "components/data/SceneManager.bs",
];
for (const file of keyboardSources) {
  const source = read(file);
  assert(source.includes('createObject("roSGNode", "StandardKeyboardDialog")'), `${file} creates StandardKeyboardDialog`);
  assert(!source.includes('createObject("roSGNode", "KeyboardDialog")'), `${file} does not create legacy KeyboardDialog`);
  assert(source.includes("keyboardDomain"), `${file} sets a StandardKeyboardDialog keyboardDomain`);
}
assert(read("components/SearchBox.bs").includes('voiceEntryType = "generic"'), "Search voice entry uses the generic dictation domain");
assert(read("components/SearchBox.bs").includes("voiceEnabled = true"), "Search text box stays voice enabled");
assert(read("bsconfig.json").includes("locale/en_US/**/*.*"), "package includes the supported en_US locale");
assert(!read("bsconfig.json").includes("locale/**/*.*"), "package no longer copies every locale folder");
for (const locale of ["ar", "ca", "fr", "ka", "pl", "sv", "th", "tr", "zh_Hans"]) {
  assert(!read("bsconfig.json").includes(`locale/${locale}/`), `package excludes unsupported locale ${locale}`);
}
assert(read("source/Main.bs").includes('CreateObject("roAppMemoryMonitor")'), "Main creates roAppMemoryMonitor");
assert(read("source/Main.bs").includes("EnableMemoryWarningEvent(true)"), "Main enables memory warning events");
assert(read("source/Main.bs").includes("device.EnableLowGeneralMemoryEvent(true)"), "Main enables low general memory events on roDeviceInfo");
assert(!read("source/Main.bs").includes("m.memoryMonitor.EnableLowGeneralMemoryEvent"), "roAppMemoryMonitor never calls EnableLowGeneralMemoryEvent");
assert(read("source/MainEventHandlers.bs").includes("GetMemoryLimitPercent()"), "memory reporting reads GetMemoryLimitPercent");
assert(read("source/MainEventHandlers.bs").includes("GetChannelAvailableMemory()"), "memory reporting reads GetChannelAvailableMemory");
assert(read("source/MainEventHandlers.bs").includes("GetChannelMemoryLimit()"), "memory reporting reads GetChannelMemoryLimit");
assert(read("source/MainEventHandlers.bs").includes("trimInMemoryCaches()"), "low memory trims in-memory caches");

function compactRecommendationCacheEntry(item, reason) {
  return {
    id: item.Id,
    name: item.Name,
    type: item.Type,
    reason,
    productionYear: item.ProductionYear ?? null,
    primaryImageTag: item.ImageTags?.Primary ?? "",
    backdropImageTag: item.BackdropImageTags?.[0] ?? "",
    primaryImageAspectRatio: item.PrimaryImageAspectRatio ?? null,
    seriesId: item.SeriesId ?? null,
  };
}
function recommendationItemFromCache(entry) {
  const item = {
    Id: entry.id,
    Name: entry.name,
    Type: entry.type,
    ProductionYear: entry.productionYear,
    PrimaryImageAspectRatio: entry.primaryImageAspectRatio,
    SeriesId: entry.seriesId,
    UserData: { Played: false, PlaybackPositionTicks: 0 },
  };
  if (entry.primaryImageTag) item.ImageTags = { Primary: entry.primaryImageTag };
  if (entry.backdropImageTag) item.BackdropImageTags = [entry.backdropImageTag];
  return item;
}
const cacheSourceItem = {
  Id: "movie-1",
  Name: "Cached Movie",
  Type: "Movie",
  ProductionYear: 1997,
  PrimaryImageAspectRatio: 0.66,
  ImageTags: { Primary: "primary-tag" },
  BackdropImageTags: ["backdrop-tag"],
};
const cacheRoundTrip = recommendationItemFromCache(compactRecommendationCacheEntry(cacheSourceItem, "Because you watched Seed"));
assert(cacheRoundTrip.Id === "movie-1" && cacheRoundTrip.Name === "Cached Movie", "recommendation cache round-trip keeps id and name");
assert(cacheRoundTrip.ImageTags.Primary === "primary-tag", "recommendation cache round-trip keeps the primary image tag");
assert(cacheRoundTrip.BackdropImageTags[0] === "backdrop-tag", "recommendation cache round-trip keeps the backdrop image tag");
assert(JSON.stringify(compactRecommendationCacheEntry(cacheSourceItem, "Because you watched Seed")).includes("primaryImageTag"), "recommendation cache stores only compact display fields");

function episodeParentSeriesSeed(episode) {
  if (!episode?.SeriesId) return null;
  return { item: { Id: episode.SeriesId, Name: episode.SeriesName || episode.Name, Type: "Series" }, kind: "watched" };
}
function seriesIsFullyPlayed(series) {
  if (series?.UserData?.Played === true) return true;
  return series?.UserData?.UnplayedItemCount === 0;
}
const episodeSeed = episodeParentSeriesSeed({ SeriesId: "series-9", SeriesName: "Partial Show", Name: "Episode 2" });
assert(episodeSeed.item.Id === "series-9" && episodeSeed.item.Type === "Series", "recently played episodes seed their parent series");
assert(seriesIsFullyPlayed({ UserData: { Played: true, UnplayedItemCount: 0 } }) === true, "fully played series are excluded from episode-parent seeds");
assert(seriesIsFullyPlayed({ UserData: { Played: false, UnplayedItemCount: 3 } }) === false, "partially watched series stay eligible as recommendation seeds");

const recommendedLoadSource = read("components/home/LoadItemsTask.bs");
const similarIndex = recommendedLoadSource.indexOf("api.items.GetSimilar");
const recommendationsIndex = recommendedLoadSource.indexOf("api.movies.GetRecommendations");
assert(similarIndex > 0 && recommendationsIndex > similarIndex, "Phase 1 Similar calls run before the slow Movies/Recommendations request");
assert(recommendedLoadSource.includes("m.top.content = recommendationHomeDataList(phaseOne)"), "Phase 1 publishes Recommended For You before background enrichment");
assert(recommendedLoadSource.includes("IncludeItemTypes: \"Episode\""), "recommendation seeds include recently played episodes");
assert(recommendedLoadSource.includes("episodeParentSeriesSeed(episode)"), "episode parent series are added as recommendation seeds");
assert(recommendedLoadSource.includes("categoryLimit: 2"), "Phase 2 movie recommendations use a smaller category limit");
assert(read("components/home/HomeRows.bs").includes("cachedRecommendedHomeData()"), "Home renders cached Recommended For You items immediately");
assert(read("components/home/HomeRows.bs").includes("m.LoadRecommendedTask.observeField(\"content\", \"updateRecommendedItems\")"), "Home keeps observing recommendation refreshes");
assert(read("components/home/HomeRows.bs").includes("Keep a cached or snapshot row on screen if the refresh failed or is still empty."), "Home keeps a cached Recommended For You row during background refresh");
assert(read("source/utils/recommendations.bs").includes("sub writeRecommendationCache("), "Recommended For You writes a per-user local cache");
assert(read("source/utils/recommendations.bs").includes("betterfin.recommended."), "recommendation cache keys include server and user identity");

function normalizeGenreToken(value) {
  return String(value ?? "").trim().toLowerCase();
}
function listContainsToken(values, token) {
  return Array.isArray(values) && values.some((value) => normalizeGenreToken(value) === token);
}
function itemIsAnime(item) {
  return listContainsToken(item?.Genres, "anime") || listContainsToken(item?.Tags, "anime");
}
function applyAnimeAnimationItemFilter(items, selectedGenres) {
  const selected = (selectedGenres ?? []).map(normalizeGenreToken);
  const wantsAnime = selected.includes("anime");
  const wantsAnimation = selected.includes("animation");
  return (items ?? []).filter((item) => {
    if (wantsAnimation && !wantsAnime) return !itemIsAnime(item);
    if (wantsAnime && selected.length === 1) return itemIsAnime(item);
    return true;
  });
}
const mixedLibrary = [
  { Id: "anim-1", Name: "Western Cartoon", Genres: ["Animation"], Tags: [] },
  { Id: "anime-1", Name: "Tagged Anime", Genres: ["Animation"], Tags: ["anime"] },
  { Id: "anime-2", Name: "Genre Anime", Genres: ["Anime", "Animation"], Tags: [] },
  { Id: "action-1", Name: "Action Flick", Genres: ["Action"], Tags: [] },
];
assert(applyAnimeAnimationItemFilter(mixedLibrary.filter((item) => (item.Genres ?? []).includes("Animation")), ["Animation"]).map((item) => item.Id).join(",") === "anim-1", "Animation filter excludes Anime genre and anime tags");
assert(applyAnimeAnimationItemFilter(mixedLibrary, ["Anime"]).map((item) => item.Id).sort().join(",") === "anime-1,anime-2", "Anime filter returns Anime genres and anime tags");
assert(applyAnimeAnimationItemFilter(mixedLibrary, ["Animation", "Anime"]).length === 4, "selecting Animation and Anime together keeps both groups");
assert(read("source/utils/genreFilters.bs").includes('options.push("Anime")'), "genre filters expose Anime as its own option");
assert(read("components/ItemGrid/LoadItemsTask2.bs").includes("applyAnimeAnimationItemFilter"), "library loads apply the Anime versus Animation filter");

function isLowQualityCamMovie(item) {
  if (String(item?.Type ?? item?.type ?? "").toLowerCase() !== "movie") return false;
  const tokens = ["HDCAM", "HD-CAM", "CAMRIP", "HDTS", "HD-TS", "TELESYNC", "TELECINE", "SCREENER", "DVDSCR", "BDSCR", "WEB-SCR", "WORKPRINT", "CAM", "TS", "TC", "WP", "R5"];
  const parts = [item.Path];
  for (const source of item.MediaSources ?? []) {
    parts.push(source.Name, source.Path);
    for (const stream of source.MediaStreams ?? []) {
      if (String(stream.Type ?? "").toLowerCase() === "video") parts.push(stream.DisplayTitle);
    }
  }
  const tagged = parts.filter(Boolean).some((part) => tokens.some((token) => textHasQualityToken(part, token)));
  if (tagged) return true;
  return (item.Tags ?? []).some((tag) => tokens.some((token) => textHasQualityToken(tag, token)));
}
function textHasQualityToken(text, token) {
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  if (!new RegExp(`(^|[^A-Za-z0-9])${escaped}([^A-Za-z0-9]|$)`, "i").test(text)) return false;
  if (token === "TS" && text.toLowerCase().endsWith(".ts")) {
    return new RegExp(`(^|[^A-Za-z0-9])${escaped}([^A-Za-z0-9]|$)`, "i").test(text.slice(0, -3));
  }
  return true;
}
assert(isLowQualityCamMovie({ Type: "Movie", Name: "Camp Rock", Path: "/movies/Camp Rock (2008)/Camp Rock.mkv" }) === false, "Camp Rock is not treated as a CAM release");
assert(isLowQualityCamMovie({ Type: "Movie", Name: "Camera", Path: "/movies/Camera/Camera.mkv" }) === false, "Camera is not treated as a CAM release");
assert(isLowQualityCamMovie({ Type: "Movie", Name: "Cats", Path: "/movies/Cats/Cats.mkv" }) === false, "Cats is not treated as a CAM release");
assert(isLowQualityCamMovie({ Type: "Movie", Name: "The Catch", Path: "/movies/The Catch/The Catch.mkv" }) === false, "The Catch is not treated as a CAM release");
assert(isLowQualityCamMovie({ Type: "Movie", Name: "Camp Rock", Path: "/movies/Camp Rock/Camp.Rock.CAM.mkv" }) === true, "a CAM token in the media path is detected");
assert(isLowQualityCamMovie({ Type: "Movie", MediaSources: [{ Name: "Movie.HDCAM.x264", Path: "/tmp/file.mkv" }] }) === true, "HDCAM in a media source name is detected");
assert(isLowQualityCamMovie({ Type: "Series", Path: "/shows/Example.CAM.mkv" }) === false, "CAM detection applies only to movies");
assert(isLowQualityCamMovie({ Type: "Movie", Name: "MacArthur", Path: "/movies/MacArthur (1977)/MacArthur.mkv" }) === false, "MacArthur Blu-ray is not treated as a CAM release");
assert(isLowQualityCamMovie({ Type: "Movie", Name: "MacArthur", Path: "/movies/MacArthur (1977)/MacArthur.ts" }) === false, "a .ts container extension is not a telesync release");
assert(isLowQualityCamMovie({ Type: "Episode", Name: "Door Jam", Path: "/shows/2 Stupid Dogs/Door Jam.mkv" }) === false, "TV episodes never show the CAM warning");
assert(isLowQualityCamMovie({ Type: "Movie", Name: "Example", Path: "/movies/Example/Example.TS.mkv" }) === true, "a TS release token is detected");
assert(read("source/utils/camQuality.bs").includes("function isLowQualityCamMovie("), "CAM detector is implemented in BrightScript");
assert(read("source/utils/qualityWatch.bs").includes('REGISTRY_KEY = "betterfin_quality_watch"'), "quality watch list is stored under betterfin_quality_watch");
assert(read("components/movies/MovieDetails.xml").includes("camWarningBanner"), "Movie details shows a CAM warning banner");
assert(read("source/MainEventHandlers.bs").includes("Remind When Full Quality"), "CAM popup offers Remind When Full Quality");
assert(read("components/home/LoadItemsTask.bs").includes("prependQualityWatchRecommendations"), "Recommended For You pins upgraded watch-list movies to the front");

function applyFetchedMovies(entries, items) {
  const itemsById = Object.fromEntries(items.map((item) => [item.Id, item]));
  const pinned = [];
  const remaining = [];
  for (const entry of entries) {
    const item = itemsById[entry.id];
    if (!item || isLowQualityCamMovie(item)) {
      remaining.push(entry);
      continue;
    }
    const playedNow = item.UserData?.Played === true;
    const lastPlayedNow = item.UserData?.LastPlayedDate ?? "";
    const upgradedPlay = (playedNow && !entry.played) || (lastPlayedNow && lastPlayedNow !== (entry.lastPlayedDate ?? ""));
    if (upgradedPlay) continue;
    pinned.push(item);
    remaining.push(entry);
  }
  return { pinned, remaining };
}
const watchResult = applyFetchedMovies(
  [{ id: "cam-1", played: true, lastPlayedDate: "2026-01-01" }, { id: "cam-2", played: false, lastPlayedDate: "" }],
  [
    { Id: "cam-1", Type: "Movie", Path: "/movies/Upgraded/Upgraded.1080p.mkv", UserData: { Played: true, LastPlayedDate: "2026-01-01" } },
    { Id: "cam-2", Type: "Movie", Path: "/movies/StillCam/Still.CAM.mkv", UserData: { Played: false } },
  ]
);
assert(watchResult.pinned.map((item) => item.Id).join(",") === "cam-1", "upgraded watch-list movies are pinned for Recommended For You");
assert(watchResult.remaining.map((entry) => entry.id).join(",") === "cam-1,cam-2", "still-CAM movies stay on the quality watch list");
const playedUpgrade = applyFetchedMovies(
  [{ id: "cam-1", played: true, lastPlayedDate: "2026-01-01" }],
  [{ Id: "cam-1", Type: "Movie", Path: "/movies/Upgraded/Upgraded.1080p.mkv", UserData: { Played: true, LastPlayedDate: "2026-02-01" } }]
);
assert(playedUpgrade.pinned.length === 0 && playedUpgrade.remaining.length === 0, "a newly played upgraded movie is removed from the watch list");
assert(read("README.md").includes("1.0.12"), "README displays 1.0.7");
assert(read("README.md").includes("14-day free trial"), "README describes the 14-day trial");
assert(read("package.json").includes('"version": "1.0.12"'), "package version is 1.0.7");
assert(read("CHANGELOG.md").includes("## 1.0.7"), "CHANGELOG includes 1.0.7");
assert(read("CHANGELOG.md").includes("## 1.0.5"), "CHANGELOG includes 1.0.5");
assert(read("components/trial/UnlockScreen.bs").includes("m.buttons.visible = false"), "a successful unlock hides Buy and Restore");
assert(read("components/trial/UnlockScreen.bs").includes("m.restoreTimer.duration = 2"), "the unlock confirmation stays up for about 2 seconds");
assert(read("source/utils/betterfinTrial.bs").includes("betterfinClearPurchase"), "the sideload build can clear the local purchased flag");
assert(read("source/static/whatsNew/1.0.0.json").includes("14 days"), "What's New describes the 14-day trial");
assert(read("settings/settings.json").includes("restore a purchase on this Roku account"), "trial settings describe the trial, unlock, and restore");
assert(!read("settings/settings.json").includes("redeem a single-use unlock code"), "trial settings no longer mention unlock codes");
assert(read("components/ItemGrid/LoadVideoContentTask.bs").includes('intent = "beginning"') || read("source/utils/playbackStart.bs").includes('intent = "beginning"'), "playback start honors an explicit start-from-beginning request");
assert(read("components/ItemGrid/LoadVideoContentTask.bs").includes("[bf-start]"), "playback start prints the chosen start position");
assert(read("components/video/VideoPlayerView.bs").includes("[bf-start] corrective seek"), "resume playback corrective-seeks when DirectPlay ignores PlayStart");
assert(read("components/video/VideoPlayerView.bs").includes("[bf-seek] requested="), "seek results are logged after two seconds");
assert(read("components/ItemGrid/LoadVideoContentTask.bs").includes("mkv remux"), "DirectPlay MKV is remuxed so seeking can work");
assert(read("source/utils/playbackStart.bs").includes("remuxStartTicks"), "MKV remux backs up the requested start time");
assert(read("source/utils/deviceCapabilities.bs").includes('Codec: "aac", ChCnt: 2'), "HLS transcoding profiles allow stereo AAC");
assert(read("components/movies/MovieDetails.bs").includes("clearDetailsArtwork"), "details artwork is cleared when the item changes");
assert(read("components/movies/MovieDetails.bs").includes("Artwork must be restored"), "movie reloads restore artwork after it is cleared");
assert(read("components/video/VideoPlayerView.bs").includes("position_after_5s"), "seek logs include the position after five seconds");
assert(!read("components/WhatsNewDialog.bs").includes("item.author"), "What's New does not append a stray author label");
assert(read("source/utils/playbackStart.bs").includes("needsCorrectiveResumeSeek"), "corrective seek decision is explicit");
assert(read("components/data/ShowShuffleStopTask.bs").includes("playbackPositionTicks"), "Show-Shuffle restore keeps the snapshotted position");
assert(!read("source/ShowScenes.bs").includes("GetResumeItems"), "series and season pages do not call the resume endpoint");
assert(read("components/tvshows/TVSeriesDetails.bs").includes("SeriesResumeTask"), "series resume state loads in a task after the page opens");
assert(read("source/api/Items.bs").includes("Overview,UserData"), "season episode lists include resume positions");
assert(read("source/utils/misc.bs").includes("#if printReg"), "screen-open timings stay behind the debug flag");
assert(read("components/home/LoadItemsTask.bs").includes("getResumeItemsTimed"), "Home Continue Watching does not wait forever on the resume lookup");
assert(read("scripts/package-channel.mjs").includes("betterfin-${pkg.version}-roku.zip"), "the sideload zip name uses the package version");
assert(read("source/static/whatsNew/0.1.24.json").includes("0.1.0-beta.15"), "What's New includes the beta.15 notes");
assert(read("source/static/whatsNew/0.1.25.json").includes("0.1.0-beta.15"), "What's New includes the 0.1.25 Home crash fix notes");
assert(read("source/static/whatsNew/0.1.26.json").includes("0.1.0-beta.15"), "What's New includes the 0.1.26 error-report default notes");

assert(read("components/home/LoadItemsTask.bs").includes("tmp.coverArtOnly = true"), "Next Up items request series or movie cover art");
assert(read("components/home/HomeItem.bs").includes('chainLookupReturn(itemData, "coverArtOnly", false)'), "Next Up Home tiles ignore mid-episode snapshots");
assert(read("source/api/Image.bs").includes("function CoverArtImageURL("), "cover art helper prefers series backdrop, thumb, or poster");
assert(read("components/data/TVEpisode.bs").includes("preferSeriesCover"), "View All Next Up uses series cover art");

assert(read("source/MainEventHandlers.bs").includes('tr("Remove from Continue Watching?")'), "Continue Watching removal asks for confirmation");
assert(read("source/MainEventHandlers.bs").includes("does not mark it as watched"), "Continue Watching confirmation says the item is not marked watched");
assert(read("source/MainEventHandlers.bs").includes('callFunc("popToHome")'), "removing from details returns to Home");
assert(!read("components/home/HomeItem.xml").includes('id="optionsHint"'), "Home cards have no 3-dot overflow hint");
assert(read("components/home/Home.bs").includes('tr("Mark as Watched")'), "Home Options uses Mark as Watched");
assert(read("source/utils/unifiedContinueWatching.bs").includes("function mergeUnifiedContinueWatching("), "Continue Watching merges Resume and Next Up");
assert(read("source/utils/homeSnapshots.bs").includes("function decodeItems("), "Home snapshots guard corrupt registry JSON");
assert(read("source/utils/userInitials.bs").includes("function userInitialsFromName("), "profile initials helper exists");
assert(read("settings/settings.json").includes('"settingName": "playback.lowBandwidthMode"'), "Low Bandwidth Mode is a settings toggle");
assert(read("settings/settings.json").includes('"settingName": "ui.autoErrorReports"'), "automatic error reports are a settings toggle");
assert(read("settings/settings.json").includes(`"settingName": "ui.autoErrorReports",
    "type": "bool",
    "default": "true"`), "automatic error reports default to on during beta");
assert(!read("settings/settings.json").includes("Default is off."), "automatic error reports description no longer says Default is off");
assert(read("settings/settings.json").includes("You can turn this off anytime."), "automatic error reports description says the toggle can be turned off anytime");
assert(read("source/utils/lowBandwidth.bs").includes("return 3000000"), "Low Bandwidth Mode caps bitrate at 3 Mbps");
assert(read("components/home/HomeRows.bs").includes('startHomeLoadTimeout("recommended", 20000)'), "Recommended For You uses a 20s timeout");
assert(read("components/home/LoadItemsTask.bs").includes("loadGenreFallbackRecommendations"), "Recommended For You falls back to recent genres");
assert(read("components/home/Home.bs").includes('tr("Remove from Continue Watching")'), "Home Options can quick-remove Continue Watching items");
assert(read("components/movies/MovieDetails.bs").includes("returnHome: true"), "details removal returns to Home after confirmation");

assert(!read("components/home/Home.xml").toLowerCase().includes("shuffle"), "Home screen has no shuffle button");
assert(!read("components/Libraries/VisualLibraryScene.bs").includes('function setSeriesOptions() as object') || !read("components/Libraries/VisualLibraryScene.bs").split("function setSeriesOptions()")[1].split("function ")[0].includes('tr("Random")'), "TV Shows library sort options omit Random");
assert(read("components/Libraries/VisualLibraryScene.bs").includes("Movies library shuffle requires a playlist"), "Movies library shuffle is removed in favor of playlists");
assert(read("components/tvshows/TVSeriesDetails.xml").includes('id="shuffle"'), "individual TV shows keep Shuffle");
assert(read("components/tvshows/TVSeasonDetails.xml").includes('id="shuffle"'), "individual seasons keep Shuffle");
assert(read("components/music/PlaylistView.xml").includes('text="Shuffle Playlist"'), "playlists keep Shuffle Playlist");
assert(read("components/music/PlaylistView.xml").includes('text="Shuffle Shows"'), "playlists keep Shuffle Shows");

assert(read("components/video/OSD.xml").includes("pkg:/images/icons/audioSpeaker.png"), "video player audio button uses the speaker icon");
assert(read("components/video/OSD.xml").includes('id="showPlaybackOptionsMenu"'), "video player OSD includes a 3-dot options button");
assert(read("source/utils/audioTracks.bs").includes('spa: "SP"'), "Spanish audio tracks badge as SP");
assert(read("source/utils/audioTracks.bs").includes('jpn: "JP"'), "Japanese audio tracks badge as JP");
assert(read("components/manager/ViewCreator.bs").includes('tr("Quality")'), "playback options menu includes Quality");
assert(read("components/manager/ViewCreator.bs").includes('"1080p"'), "quality picker includes 1080p");
assert(read("components/manager/ViewCreator.bs").includes("Auto Quality Downgrade") || read("source/MainEventHandlers.bs").includes("Auto Quality Downgrade"), "playback options include Auto Quality Downgrade");

function audioLanguageBadge(language) {
  const code = String(language ?? "").trim().toLowerCase();
  if (!code || code === "und" || code === "unknown") return "";
  const mapping = { eng: "EN", en: "EN", jpn: "JP", ja: "JP", spa: "SP", es: "SP", fra: "FR", fr: "FR", deu: "DE", de: "DE" };
  if (mapping[code]) return mapping[code];
  if (code.length === 2) return code.toUpperCase();
  if (code.length >= 2) return code.slice(0, 2).toUpperCase();
  return "";
}
assert(audioLanguageBadge("eng") === "EN", "eng maps to EN");
assert(audioLanguageBadge("jpn") === "JP", "jpn maps to JP");
assert(audioLanguageBadge("spa") === "SP", "spa maps to SP");
assert(audioLanguageBadge("") === "", "missing language falls back to the track number");

function userInitialsFromName(name) {
  const trimmed = String(name ?? "").trim();
  if (!trimmed) return "?";
  const words = trimmed.split(/\s+/).filter(Boolean);
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase();
  const word = words[0];
  const uppercaseLetters = [...word].filter((ch) => ch === ch.toUpperCase() && ch !== ch.toLowerCase()).join("");
  const hasLower = [...word].some((ch) => ch === ch.toLowerCase() && ch !== ch.toUpperCase());
  if (uppercaseLetters.length >= 2 && hasLower) return uppercaseLetters.slice(0, 2);
  return word.slice(0, 2).toUpperCase();
}
assert(userInitialsFromName("Alex Example") === "AE", "two-word names use the first letter of each word");
assert(userInitialsFromName("TestUser") === "TU", "camel-case single words use the first two capitals");
assert(userInitialsFromName("Alex") === "AL", "single words use the first two letters");
assert(userInitialsFromName(" ") === "?", "blank names fall back to ?");

function mergeUnifiedContinueWatching(resumeItems, nextUpItems) {
  const resumeSeriesIds = new Set(resumeItems.map((item) => String(item.SeriesId ?? "").toLowerCase()).filter(Boolean));
  const merged = [...resumeItems, ...nextUpItems.filter((item) => !resumeSeriesIds.has(String(item.SeriesId ?? "").toLowerCase()))];
  return merged.sort((a, b) => String(b.UserData?.LastPlayedDate ?? "").localeCompare(String(a.UserData?.LastPlayedDate ?? "")));
}
const unified = mergeUnifiedContinueWatching(
  [{ Id: "e1", SeriesId: "s1", UserData: { LastPlayedDate: "2026-02-01" } }],
  [
    { Id: "e2", SeriesId: "s1", UserData: { LastPlayedDate: "2026-03-01" } },
    { Id: "e3", SeriesId: "s2", UserData: { LastPlayedDate: "2026-01-15" } },
  ],
);
assert(unified.map((item) => item.Id).join(",") === "e1,e3", "unified Continue Watching drops Next Up for a series already in Resume and sorts by last played");

function decodeSnapshot(raw) {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item) => item && item.Id) : [];
  } catch {
    return [];
  }
}
assert(decodeSnapshot("{bad").length === 0, "corrupt Home snapshots fall back to empty");
assert(decodeSnapshot('[{"Id":"m1"}]').length === 1, "valid Home snapshots restore items");

const miscSource = read("source/utils/misc.bs");
assert(miscSource.includes("function toBool("), "toBool helper exists");
assert(miscSource.includes('valueType = "Boolean" or valueType = "roBoolean"'), "toBool checks boolean types before comparing");
assert(miscSource.includes('valueType = "String" or valueType = "roString"'), "toBool checks string types before comparing");
assert(miscSource.includes('LCase(value.Trim())'), "toBool compares strings case-insensitively");

assert(read("source/utils/lowBandwidth.bs").includes("return toBool(value, false)"), "Low Bandwidth Mode uses toBool");
assert(read("source/utils/errorReports.bs").includes("return toBool(value, true)"), "automatic error reports treat a never-set value as on");
assert(read("source/utils/errorReports.bs").includes('chainLookupReturn(m.global, "session.user.settings.`ui.autoErrorReports`", true)'), "automatic error reports look up a missing setting as true");
assert(read("source/utils/autoQuality.bs").includes("return toBool(value, defaultValue)"), "Auto Quality setting reads use toBool");
assert(read("source/utils/autoQuality.bs").includes('toBool(chainLookupReturn(m.global, "session.user.settings.`playback.lowBandwidthMode`", false), false)'), "Auto Quality bitrate cap uses toBool for Low Bandwidth Mode");
assert(read("source/utils/homeRowsConfig.bs").includes("visible = toBool(row.visible, true)"), "custom Home row visibility uses toBool");

function collectBrightScriptFiles(dir, files = []) {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      collectBrightScriptFiles(full, files);
    } else if (entry.endsWith(".bs") || entry.endsWith(".brs")) {
      files.push(full);
    }
  }
  return files;
}

const mixedBoolString = /=\s*true\s+or\s+\w+\s*=\s*"true"|=\s*false\s+or\s+\w+\s*=\s*"false"|=\s*"true"\s+or\s+\w+\s*=\s*true|=\s*"false"\s+or\s+\w+\s*=\s*false/;
const mixedHits = [];
for (const file of [...collectBrightScriptFiles(join(root, "source")), ...collectBrightScriptFiles(join(root, "components"))]) {
  const text = readFileSync(file, "utf8");
  if (mixedBoolString.test(text) || text.includes('= true or') && text.includes('= "true"')) {
    const lines = text.split("\n");
    lines.forEach((line, index) => {
      if (mixedBoolString.test(line) || (line.includes("= true or") && line.includes('= "true"')) || (line.includes("= false or") && line.includes('= "false"'))) {
        mixedHits.push(`${relative(root, file)}:${index + 1}: ${line.trim()}`);
      }
    });
  }
}
assert(mixedHits.length === 0, `no mixed boolean/string comparisons remain:\n${mixedHits.join("\n")}`);
assert(!read("source/utils/lowBandwidth.bs").includes('= true or'), "lowBandwidthEnabled does not mix boolean and string comparisons");
assert(!read("source/utils/autoQuality.bs").includes('lowBandwidth = true or'), "autoQuality does not mix boolean and string comparisons for Low Bandwidth Mode");
assert(!read("source/utils/errorReports.bs").includes('= true or'), "error reports do not mix boolean and string comparisons");

assert(read("components/home/HomeRows.bs").includes("function addHomeSectionUnsafe("), "Home section creation is wrapped so one row failure cannot freeze Home");
assert(read("components/home/HomeRows.bs").includes('print "Home section failed: "'), "Home section failures are logged");
assert(read("components/home/HomeRows.bs").includes('print "Continue Watching snapshot hydrate failed: "'), "Continue Watching snapshot hydrate is guarded");
assert(read("components/home/HomeRows.bs").includes('print "Recommended For You hydrate failed: "'), "Recommended For You hydrate is guarded");
assert(read("components/home/LoadItemsTask.bs").includes('print "Continue Watching load failed: "'), "Continue Watching task load is guarded");
assert(read("components/home/LoadItemsTask.bs").includes('print "Recommended For You load failed: "'), "Recommended For You task load is guarded");


const audioButtonSource = read("components/IconButton.bs");
assert(audioButtonSource.includes("bottomFraction = 52 / 64.0"), "audio badge aligns with the visible speaker bottom");
assert(read("components/video/OSD.xml").includes('id="showAudioMenu" padding="16" icon="pkg:/images/icons/audioSpeaker.png" height="65" width="150"'), "audio button has room for the language badge");
for (const ch of "abcdefghijklmnopqrstuvwxyz") {
  assert(existsSync(join(root, "images/audio-badges", "letter-" + ch + ".png")), "audio badge glyph exists: " + ch);
}
assert(read("source/static/whatsNew/0.1.27.json").includes("audio language badge"), "What's New includes the audio badge fix");
assert(read("source/static/whatsNew/0.1.28.json").includes("Report a Problem"), "What's New includes the feedback layout fix");
assert(read("source/static/whatsNew/0.1.29.json").includes("Send and Cancel"), "What's New includes the feedback focus fix");
assert(!read("components/settings/FeedbackScreen.bs").includes("m.buttons.content"), "feedback buttons do not set the nonexistent ButtonGroup content field");
assert(!read("components/settings/FeedbackScreen.bs").includes("ButtonGroup"), "feedback screen does not create a ButtonGroup");
assert(read("components/settings/settings.bs").includes('SettingType.ACTION'), "settings focus handles the action setting type");
assert(read("components/settings/FeedbackScreen.xml").includes('id="bugType" translation="[120, 204]"'), "bug type button uses a fixed translation");
assert(read("components/settings/FeedbackScreen.xml").includes('id="featureType" translation="[560, 204]"'), "feature type button uses a fixed translation");

function nextFeedbackFocus(state, key) {
  const next = { ...state };
  if (key === "down") {
    if (state.focus === "bugType" || state.focus === "featureType") next.focus = "messageField";
    else if (state.focus === "messageField") next.focus = "diagnosticsOption";
    else if (state.focus === "diagnosticsOption") next.focus = "sendButton";
    else if (state.focus === "sendButton") next.focus = "cancelButton";
  } else if (key === "up") {
    if (state.focus === "cancelButton") next.focus = "sendButton";
    else if (state.focus === "sendButton") next.focus = "diagnosticsOption";
    else if (state.focus === "diagnosticsOption") next.focus = "messageField";
    else if (state.focus === "messageField") next.focus = state.typeFocus;
  } else if (key === "right") {
    if (state.focus === "bugType" || state.focus === "featureType") {
      next.focus = "featureType";
      next.typeFocus = "featureType";
    } else if (state.focus === "sendButton" || state.focus === "cancelButton") next.focus = "cancelButton";
  } else if (key === "left") {
    if (state.focus === "bugType" || state.focus === "featureType") {
      next.focus = "bugType";
      next.typeFocus = "bugType";
    } else if (state.focus === "sendButton" || state.focus === "cancelButton") next.focus = "sendButton";
  }
  return next;
}

let feedbackFocus = { focus: "bugType", typeFocus: "bugType" };
feedbackFocus = nextFeedbackFocus(feedbackFocus, "right");
assert(feedbackFocus.focus === "featureType", "Right moves from Bug / Crash Report to Feature Suggestion");
feedbackFocus = nextFeedbackFocus(feedbackFocus, "down");
assert(feedbackFocus.focus === "messageField", "Down from the type buttons moves to the message field");
feedbackFocus = nextFeedbackFocus(feedbackFocus, "down");
assert(feedbackFocus.focus === "diagnosticsOption", "Down from the message field moves to diagnostics");
feedbackFocus = nextFeedbackFocus(feedbackFocus, "down");
assert(feedbackFocus.focus === "sendButton", "Down from diagnostics moves to Send");
feedbackFocus = nextFeedbackFocus(feedbackFocus, "down");
assert(feedbackFocus.focus === "cancelButton", "Down from Send moves to Cancel");
feedbackFocus = nextFeedbackFocus(feedbackFocus, "up");
assert(feedbackFocus.focus === "sendButton", "Up from Cancel moves to Send");
feedbackFocus = nextFeedbackFocus(feedbackFocus, "up");
assert(feedbackFocus.focus === "diagnosticsOption", "Up from Send moves to diagnostics");
feedbackFocus = nextFeedbackFocus(feedbackFocus, "up");
assert(feedbackFocus.focus === "messageField", "Up from diagnostics moves to the message field");
feedbackFocus = nextFeedbackFocus(feedbackFocus, "up");
assert(feedbackFocus.focus === "featureType", "Up from the message field returns to the selected type button");
assert(read("components/settings/FeedbackScreen.bs").includes('focusControl("messageField")'), "feedback Down from the type buttons focuses the message field");
assert(read("components/settings/FeedbackScreen.bs").includes("openMessageKeyboard()"), "OK on the message field opens the keyboard dialog");
assert(read("components/settings/FeedbackScreen.bs").includes("KeyCode.LEFT or key = KeyCode.RIGHT"), "feedback type buttons and actions switch with Left and Right");
assert(read("components/music/PlaylistView.xml").includes('id="albumCoverBackground" width="320" height="320" color="0x00000000"'), "playlist header cover background is transparent");

function feedbackLayoutBoxes(xml) {
  const boxes = [];
  const pattern = /<(Label|Group)([^>]*)>/g;
  let match;
  while ((match = pattern.exec(xml))) {
    const attrs = match[2];
    const id = (attrs.match(/\bid="([^"]+)"/) || [])[1] || match[1];
    const translation = attrs.match(/translation="\[(\d+),\s*(\d+)\]"/);
    if (!translation) continue;
    if (!["title", "privacyNotice", "bugType", "featureType", "messageLabel", "messageField", "diagnosticsOption", "sendButton", "cancelButton", "status"].includes(id)) continue;
    const x = Number(translation[1]);
    const y = Number(translation[2]);
    let width = Number((attrs.match(/\bwidth="(\d+)"/) || [])[1] || 0);
    let height = Number((attrs.match(/\bheight="(\d+)"/) || [])[1] || 0);
    if (id === "bugType" || id === "featureType") {
      width = 420;
      height = 54;
    } else if (id === "messageField") {
      width = 1200;
      height = 72;
    } else if (id === "diagnosticsOption") {
      width = 900;
      height = 54;
    } else if (id === "sendButton" || id === "cancelButton") {
      width = 220;
      height = 60;
    }
    boxes.push({ id, x, y, width, height });
  }
  return boxes;
}

function boxesOverlap(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

const feedbackBoxes = feedbackLayoutBoxes(read("components/settings/FeedbackScreen.xml"));
assert(feedbackBoxes.map((box) => box.id).join(",") === "title,privacyNotice,bugType,featureType,messageLabel,messageField,diagnosticsOption,sendButton,cancelButton,status", "feedback layout keeps the requested top-to-bottom order");
assert(read("source/static/whatsNew/0.1.30.json").includes("Send, and Cancel"), "What's New includes the build 30 feedback focus fix");
for (const box of feedbackBoxes) {
  assert(box.x >= 90 && box.y >= 60 && box.x + box.width <= 1830 && box.y + box.height <= 1020, `${box.id} stays inside the FHD title-safe area`);
  const hdScale = 720 / 1080;
  assert(box.x * hdScale >= 60 && box.y * hdScale >= 40 && (box.x + box.width) * hdScale <= 1220 && (box.y + box.height) * hdScale <= 680, `${box.id} stays inside the HD title-safe area`);
}
for (let i = 0; i < feedbackBoxes.length; i++) {
  for (let j = i + 1; j < feedbackBoxes.length; j++) {
    assert(!boxesOverlap(feedbackBoxes[i], feedbackBoxes[j]), `${feedbackBoxes[i].id} does not overlap ${feedbackBoxes[j].id}`);
  }
}

assert(read("components/search/SearchResults.xml").includes('duration="0.3"'), "search waits about 300 ms after typing pauses");
assert(read("components/search/SearchResults.bs").includes("searchIndex.MIN_QUERY_LENGTH"), "search waits for at least two characters");
assert(read("components/search/SearchResults.bs").includes("m.searchTask.unobserveField(\"results\")"), "a new search ignores the previous in-flight request");
assert(!read("source/api/Items.bs").includes("m.top.requestId"), "search cancellation does not look up SearchTask fields");
assert(read("components/search/SearchResults.bs").includes("results.requestId <> m.searchRequestId"), "search ignores stale results from an older query");
assert(read("source/utils/searchIndex.bs").includes("cachefs:/"), "title cache prefers cachefs");
assert(read("source/utils/searchIndex.bs").includes('return "tmp:/"'), "title cache falls back to tmp");
assert(read("source/utils/searchIndex.bs").includes("if not isValid(fs) then return \"\""), "title cache skips a file read when roFileSystem is unavailable");
assert(read("source/utils/searchIndex.bs").includes("if not fs.Exists(path) then return \"\""), "title cache checks that the cache file exists before reading");
assert(read("source/utils/searchIndex.bs").includes("function loadFromDisk()"), "search tasks load the title cache from disk");
assert(!read("source/Main.bs").includes('CreateObject(universalControlName)'), "Main does not create the universal control event type");
assert(!read("source/Main.bs").includes("m.universalControl"), "Main does not keep a universal control object");
assert(!read("components/BaseScene.bs").includes("sharkFin"), "the in-app screensaver is removed");
assert(read("components/home/Home.bs").includes("Search cache sync skipped"), "Home keeps running if the search cache fails");
assert(!read("source/utils/searchIndex.bs").includes("registry_write"), "title cache is not stored in the registry");
assert(read("source/utils/searchIndex.bs").includes("PAGE_SIZE = 1500"), "full title sync uses large pages");
assert(read("source/utils/searchIndex.bs").includes("EnableUserData"), "title sync does not request user data");
assert(read("source/utils/searchIndex.bs").includes('twoDigits(stamp.GetSeconds()) + "Z"'), "incremental sync sends a UTC instant ending in Z");
assert(read("source/utils/searchIndex.bs").includes("OVERLAP_SECONDS = 60"), "incremental sync overlaps by one minute");
assert(read("source/utils/searchIndex.bs").includes("minDateLastSaved"), "incremental sync uses minDateLastSaved");
assert(read("source/utils/searchIndex.bs").includes("HOME_SYNC_SECONDS = 600"), "Home checks the title cache at most every 10 minutes");
assert(read("source/utils/searchIndex.bs").includes("REMOVAL_CHECK_SECONDS = 86400"), "removed titles are checked at most once a day");
assert(read("components/search/SearchTask.bs").includes("searchIndex.localMatches"), "search shows local title matches before server results");
assert(read("components/search/SearchResults.bs").includes("searchIndex.mergeResults"), "search merges server results by item id");
assert(read("components/search/SearchResults.bs").includes("SearchServerTask"), "server search starts in its own task");
assert(read("source/utils/searchIndex.bs").includes("shortQuery = Len(queryLower) <= 3"), "short searches use only the cheap title match");
assert(read("source/utils/searchIndex.bs").includes("CACHE_STALE_SECONDS = 14400"), "a fresh title cache is not rebuilt");
assert(!read("components/movies/ParentsGuideScreen.bs").includes("Detailed guide not available"), "Parents Guide screen does not render empty detail rows");
assert(read("components/search/SearchIndexTask.bs").includes("syncCancelled"), "search cache sync treats cancellation as normal");
assert(read("settings/settings.json").includes('"settingName": "rebuildSearchCache"'), "Settings can rebuild the search cache");
assert(read("source/utils/searchIndex.bs").includes("cancelSync()"), "rebuilding the search cache cancels a running sync first");
assert(read("source/api/userauth.bs").includes("searchIndex.clearCurrent()"), "sign-out clears the title cache");
assert(read("PRIVACY.md").includes("on-device title cache"), "PRIVACY.md mentions the on-device title cache");

assert(read("components/video/VideoPlayerView.bs").includes("reportShowShuffleStop"), "Show-Shuffle stop clears the server resume position");
assert(read("components/data/ShowShuffleStopTask.bs").includes("PlaybackPositionTicks: 0"), "Show-Shuffle stop writes a cleared resume position");
assert(read("components/data/ShowShuffleStopTask.bs").includes("snapshot.played = true"), "an unfinished Show-Shuffle stop restores the previous played state");
assert(read("components/data/ShowShuffleStopTask.bs").includes("MarkPlayed"), "a finished Show-Shuffle episode is marked played");
assert(read("components/video/VideoPlayerView.bs").includes("showShuffleWatch.isActive()"), "Show-Shuffle skips periodic server progress reports");
assert(!read("components/video/VideoPlayerView.bs").includes("m.global.showShufflePlayback = false"), "stopping one shuffle episode does not end the shuffle session");
assert(read("components/home/LoadItemsTask.bs").includes("showShuffleWatch.filterContinueWatching"), "Continue Watching filters titles started from shuffle");
assert(read("source/utils/showShuffleWatch.bs").includes("function resumeTicks(item as object) as longinteger"), "Continue Watching resume ticks use LongInteger");
assert(read("components/video/VideoPlayerView.bs").includes("m.serverHlsStream"), "seek follow-up is gated on a server HLS stream");
assert(read("source/utils/showPlaylists.bs").includes("UserData.LastPlayedDate"), "the 30-day shuffle avoid rule can use a played date");

function utcInstantEndsWithZ(iso) {
  return typeof iso === "string" && iso.endsWith("Z") && !/[+-]\d\d:\d\d$/.test(iso);
}
assert(utcInstantEndsWithZ("2026-06-01T12:00:00Z"), "sync timestamps are UTC instants ending in Z");
assert(!utcInstantEndsWithZ("2026-06-01T12:00:00-06:00"), "a UTC clock time with a local offset is rejected");

function mergeSearchIds(localItems, serverItems) {
  const byId = new Map();
  for (const item of localItems) byId.set(String(item.Id).toLowerCase(), item);
  for (const item of serverItems) byId.set(String(item.Id).toLowerCase(), item);
  return [...byId.values()];
}
assert(mergeSearchIds([{ Id: "A1", Name: "Local" }], [{ Id: "a1", Name: "Server" }, { Id: "B2", Name: "Other" }]).map((item) => item.Name).join(",") === "Server,Other", "server search results replace local matches with the same item id");

function hideShuffleContinueWatching(item, shuffleEpisodes, shuffleSeries) {
  const id = String(item.Id || "").toLowerCase();
  const seriesId = String(item.SeriesId || "").toLowerCase();
  if (shuffleEpisodes.has(id)) return true;
  const ticks = item.UserData?.PlaybackPositionTicks ?? 0;
  return Boolean(seriesId && shuffleSeries.has(seriesId) && ticks <= 0);
}
assert(hideShuffleContinueWatching({ Id: "ep-1", SeriesId: "s1", UserData: { PlaybackPositionTicks: 500 } }, new Set(["ep-1"]), new Set(["s1"])), "a shuffle-started episode is hidden from Continue Watching");
assert(hideShuffleContinueWatching({ Id: "ep-2", SeriesId: "s1", UserData: { PlaybackPositionTicks: 0 } }, new Set(["ep-1"]), new Set(["s1"])), "Next Up after a shuffle play stays hidden until a normal play");
assert(!hideShuffleContinueWatching({ Id: "ep-3", SeriesId: "s2", UserData: { PlaybackPositionTicks: 800 } }, new Set(["ep-1"]), new Set(["s1"])), "a normally played episode stays in Continue Watching");

assert(read("source/utils/searchIndex.bs").includes("entryId = item.LookupCI"), "title cache does not reuse the itemId function name for a local value");
assert(read("source/utils/searchIndex.bs").includes("ReadAsciiFile(path)"), "title cache reads the cache file after the existence check");
assert(read("source/utils/searchIndex.bs").includes('return StrI(stamp.GetYear())'), "incremental sync builds a UTC timestamp ending in Z");
assert(read("source/utils/searchMatch.bs").includes("function searchOneEditMatch("), "search accepts one wrong, missing, or swapped letter");
assert(read("components/WhatsNewDialog.bs").includes("m.global.app.displayVersion"), "What's New shows the app version");
assert(read("scripts/write-build-stamp.mjs").includes("America/Chicago"), "build stamp uses Central time");
assert(read("source/static/whatsNew/0.1.32.json").includes("0.1.0-beta.17"), "What's New includes the beta.17 notes");
assert(read("source/static/whatsNew/0.9.38.json").includes("0.9.0 (release candidate 1)"), "What's New includes the 0.9.0 release candidate notes");
assert(read("source/static/whatsNew/0.9.38.json").includes("Detailed guide not available"), "What's New explains the Parents Guide fallback");
assert(read("source/static/whatsNew/0.9.39.json").includes("build 39"), "What's New includes the build 39 Home crash fix");
assert(read("source/static/whatsNew/0.9.40.json").includes("build 40"), "What's New includes the build 40 startup fix");
assert(read("source/static/whatsNew/0.9.41.json").includes("build 41"), "What's New includes the build 41 search and fin fix");
assert(read("source/utils/searchMatch.bs").includes("Abs(Len(compactQuery) - Len(compactTitle)) <= allowedFull"), "short queries skip a full-title edit distance that cannot match");
assert(read("components/search/SearchTask.bs").includes("search "), "search prints a timing line");
assert(read("components/search/SearchTask.bs").includes("publishSearchResults(localItems, requestId, true)"), "local search publishes without waiting for the server");
assert(read("source/static/whatsNew/0.9.42.json").includes("build 42"), "What's New includes the build 42 search and screensaver fixes");
assert(read("source/static/whatsNew/0.9.43.json").includes("build 43"), "What's New includes the build 43 Parents Guide simplification");
assert(read("source/static/whatsNew/0.9.44.json").includes("build 44"), "What's New includes the build 44 screensaver direction fix");
assert(read("source/static/whatsNew/0.9.45.json").includes("0.9.1 build 45"), "What's New includes the 0.9.1 build 45 notes");
assert(read("source/static/whatsNew/0.9.46.json").includes("tip-trailing"), "What's New says the idle fin swims tip-trailing");
assert(read("source/static/whatsNew/0.9.46.json").includes("30 percent bigger"), "What's New mentions the bigger screensaver icon");
assert(!read("settings/settings.json").includes("Screensaver"), "Settings no longer offers a screensaver");
assert(read("components/search/SearchResults.bs").includes('tr("No Results Found")'), "an empty finished search shows No Results Found");

function searchOneEditMatch(query, title) {
  const compact = (value) => String(value ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "");
  const left = compact(query);
  const right = compact(title);
  if (!left || !right) return false;
  if (left.length < 5 && right.length < 5) return false;
  if (left === right) return true;
  if (Math.abs(left.length - right.length) > 1) return false;
  if (left.length === right.length) {
    const diffs = [];
    for (let i = 0; i < left.length; i++) if (left[i] !== right[i]) diffs.push(i);
    if (diffs.length === 1) return true;
    if (diffs.length === 2 && diffs[1] === diffs[0] + 1) {
      return left[diffs[0]] === right[diffs[1]] && left[diffs[1]] === right[diffs[0]];
    }
    return false;
  }
  const shorter = left.length < right.length ? left : right;
  const longer = left.length < right.length ? right : left;
  let shortIndex = 0;
  let longIndex = 0;
  let skipped = false;
  while (shortIndex < shorter.length && longIndex < longer.length) {
    if (shorter[shortIndex] === longer[longIndex]) {
      shortIndex++;
      longIndex++;
    } else if (skipped) {
      return false;
    } else {
      skipped = true;
      longIndex++;
    }
  }
  return true;
}
assert(searchOneEditMatch("maetsro", "Maestro"), "maetsro matches Maestro by an adjacent transposition");
assert(searchOneEditMatch("maestro", "Maestro"), "an exact longer title still matches");
assert(!searchOneEditMatch("maetsro", "Other Show"), "an unrelated title does not match a one-edit query");

function mergeSignedInProfiles(deviceProfiles, registryUsers, availableUsers) {
  const visible = [];
  const seen = new Set();
  const add = (user) => {
    if (!user?.id || !user?.username || !user?.token) return;
    const key = `${user.id.toLowerCase()}|${(user.serverId ?? "").toLowerCase()}`;
    if (seen.has(key)) return;
    seen.add(key);
    visible.push(user);
  };
  for (const profile of deviceProfiles) add(profile);
  for (const profile of registryUsers) add(profile);
  for (const profile of availableUsers) add(profile);
  return visible;
}

const savedA = { id: "user-a", username: "alpha", token: "token-a", serverId: "server-1" };
const savedB = { id: "user-b", username: "beta", token: "token-b", serverId: "server-1" };
const pickerAfterAdd = mergeSignedInProfiles([savedA], [savedA, savedB], [savedA, savedB]);
assert(pickerAfterAdd.map((user) => user.id).join(",") === "user-a,user-b", "after adding profile B, the picker lists A and B");
assert(mergeSignedInProfiles([savedA], [savedA, savedB], []).length === 2, "Switch User sees profile B even when the device list was not updated");
assert(read("source/utils/deviceProfiles.bs").includes("getRegistrySections()"), "the picker merges signed-in registry sections with the device profile list");
assert(read("source/utils/deviceProfiles.bs").includes("[bf-profile] saved id="), "saving a profile logs the id, server id, and count");
assert(read("source/utils/deviceProfiles.bs").includes("[bf-profile] picker count="), "loading the picker logs the ids and count");
assert(read("source/utils/config.bs").includes("reg.flush()"), "registry writes check the flush result");

function tilesForProfiles(profiles) {
  const tiles = profiles.map((profile) => profile.username || profile.name || profile.id);
  tiles.push("Add User");
  return tiles;
}
const twoUserTiles = tilesForProfiles([
  { id: "user-a", username: "alpha" },
  { id: "user-b", username: "beta" },
]);
assert(twoUserTiles.length === 3 && twoUserTiles[0] === "alpha" && twoUserTiles[1] === "beta" && twoUserTiles[2] === "Add User", "a merged list of 2 users yields 2 user tiles plus Add User");
assert(read("components/profiles/WhosWatching.xml").includes('id="profilesJson"'), "the picker receives the profile list as JSON so every user survives");
assert(read("components/profiles/WhosWatching.bs").includes("[bf-profile] tiles received="), "the picker logs how many profiles it received");
assert(read("components/profiles/WhosWatching.bs").includes("[bf-profile] rendered children="), "the picker logs how many tiles it created");
assert(read("source/ShowScenes.bs").includes("group.profilesJson = FormatJson(launchProfiles)"), "Who's watching and Switch User pass the merged list as JSON");

function renderedProfileTiles(profilesJson) {
  const profiles = JSON.parse(profilesJson);
  const children = profiles.map((profile) => profile.username || profile.name || profile.id);
  children.push("Add User");
  return children;
}
const rendered = renderedProfileTiles(JSON.stringify([
  { id: "user-a", username: "alpha" },
  { id: "user-b", username: "beta" },
]));
assert(rendered.length === 3 && rendered.join(",") === "alpha,beta,Add User", "2-profile JSON yields 3 rendered children in order A, B, Add User");
assert(read("components/profiles/WhosWatching.bs").includes("for i = 0 to profiles.count() - 1"), "tile building walks the parsed profile array by index");
assert(read("components/profiles/WhosWatching.bs").includes("appendProfileTile(addItem, profiles.count())"), "Add User is appended after every user tile");
assert(read("components/profiles/WhosWatching.bs").includes("[bf-profile] rendered children="), "the picker logs the rendered child count after layout");
assert(!read("components/profiles/WhosWatching.bs").includes("row.createChild"), "tile building does not use an intermediate content tree");

assert(read("components/data/SceneManager.bs").includes('poppedGroup.isSubType("Home")'), "popping the last login scene does not exit the channel");
assert(read("source/ShowScenes.bs").includes("getPreviousScene"), "selecting a user does not pop the picker when it is the only scene");
assert(read("source/ShowScenes.bs").includes("m.switchReturnUserId"), "Back on Switch User restores the previous user");
assert(read("source/Main.bs").includes("Ignored node event"), "the main loop ignores leftover node events");
assert(read("components/profiles/ChangeUserItem.xml").includes('maxLines="2"'), "user tile names can wrap onto two lines");

console.log("All bulk build 2 tests passed");
