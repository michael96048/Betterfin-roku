function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

function playbackStartTicks(intent, savedTicks, shuffleActive) {
  if (shuffleActive) return 0;
  if (intent === "beginning") return 0;
  if (savedTicks > 0) return savedTicks;
  return 0;
}

function restoreBody(snapshot, finished) {
  if (finished) return { Played: true, PlaybackPositionTicks: 0 };
  return {
    PlaybackPositionTicks: snapshot.playbackPositionTicks,
    Played: snapshot.played === true,
    PlayCount: snapshot.playCount,
    LastPlayedDate: snapshot.lastPlayedDate
  };
}

const saved = 900000000;
assert(playbackStartTicks("resume", saved, false) === saved, "Resume uses the saved server position");
assert(playbackStartTicks("default", saved, false) === saved, "deep link, Continue Watching, and series Resume use saved ticks");
assert(playbackStartTicks("beginning", saved, false) === 0, "Play from beginning stays at the start even when a saved position exists");
assert(playbackStartTicks("resume", saved, true) === 0, "Show-Shuffle does not use the server resume position");
assert(playbackStartTicks("default", 0, false) === 0, "an item with no saved position starts at the beginning");

const snapshot = { played: false, playCount: 2, lastPlayedDate: "2026-01-02T00:00:00.000Z", playbackPositionTicks: 3300000000 };
const restored = restoreBody(snapshot, false);
assert(restored.PlaybackPositionTicks === 3300000000, "unfinished Show-Shuffle restores the snapshotted position");
assert(restored.Played === false, "unfinished Show-Shuffle restores the snapshotted played flag");
assert(restored.PlayCount === 2, "unfinished Show-Shuffle restores the snapshotted play count");
assert(restored.LastPlayedDate === snapshot.lastPlayedDate, "unfinished Show-Shuffle restores the snapshotted last played date");
const finished = restoreBody(snapshot, true);
assert(finished.Played === true && finished.PlaybackPositionTicks === 0, "a finished Show-Shuffle episode is marked played");

function isActive(showShufflePlayback) {
  return showShufflePlayback === true;
}
assert(isActive(false) === false, "a normal launch is not a Show-Shuffle session");
assert(isActive(true) === true, "Show-Shuffle is active only while its session flag is true");
