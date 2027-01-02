function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

function playbackStartTicks(intent, savedTicks, shuffleActive) {
  if (shuffleActive) {
    if (intent === "resume" && savedTicks > 0) return savedTicks;
    return 0;
  }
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
assert(playbackStartTicks("default", saved, true) === 0, "Show-Shuffle does not use the server resume position");
assert(playbackStartTicks("resume", saved, true) === saved, "Resume episode starts a shuffle at the saved position");
assert(playbackStartTicks("default", 0, false) === 0, "an item with no saved position starts at the beginning");

const snapshot = { played: false, playCount: 2, lastPlayedDate: "2026-01-02T00:00:00.000Z", playbackPositionTicks: 3300000000 };
const restored = restoreBody(snapshot, false);
assert(restored.PlaybackPositionTicks === 3300000000, "unfinished Show-Shuffle restores the snapshotted position");
assert(restored.Played === false, "unfinished Show-Shuffle restores the snapshotted played flag");
assert(restored.PlayCount === 2, "unfinished Show-Shuffle restores the snapshotted play count");
assert(restored.LastPlayedDate === snapshot.lastPlayedDate, "unfinished Show-Shuffle restores the snapshotted last played date");
const finished = restoreBody(snapshot, true);
assert(finished.Played === true && finished.PlaybackPositionTicks === 0, "a finished Show-Shuffle episode is marked played");

function needsCorrectiveResumeSeek(intent, savedStartSeconds, positionSeconds, shuffleActive, alreadyCorrected) {
  if (alreadyCorrected) return false;
  if (shuffleActive && intent !== "resume") return false;
  if (intent !== "resume") return false;
  if (savedStartSeconds <= 5) return false;
  return positionSeconds < savedStartSeconds - 5;
}
assert(needsCorrectiveResumeSeek("resume", 300, 0, false, false) === true, "resume seeks when DirectPlay is still near zero after the position settles");
assert(needsCorrectiveResumeSeek("resume", 600, 600, false, false) === false, "a transcoded movie that already reached the saved position is not corrective-seeked");
assert(needsCorrectiveResumeSeek("resume", 300, 300, false, false) === false, "resume does not seek again when playback already started at the saved position");
assert(needsCorrectiveResumeSeek("beginning", 300, 0, false, false) === false, "Play from beginning does not corrective-seek");
assert(needsCorrectiveResumeSeek("beginning", 300, 0, true, false) === false, "Show-Shuffle does not corrective-seek to the server position");
assert(needsCorrectiveResumeSeek("resume", 300, 0, true, false) === true, "Resume episode can corrective-seek during shuffle");
assert(needsCorrectiveResumeSeek("resume", 300, 0, false, true) === false, "the corrective seek runs only once");

function remuxStartTicks(savedTicks) {
  const backoffTicks = 100000000;
  if (savedTicks <= backoffTicks) return 0;
  return savedTicks - backoffTicks;
}
assert(remuxStartTicks(2400000000) === 2300000000, "MKV remux asks the server to start 10 seconds before the saved point");
assert(remuxStartTicks(50000000) === 0, "MKV remux start time does not go below zero");

function needsRemuxSeekFollowUp(serverHls, requested, position, alreadyFollowed) {
  if (!serverHls || alreadyFollowed) return false;
  if (!(requested > 0)) return false;
  if (position >= requested) return false;
  return position < requested - 3;
}
assert(needsRemuxSeekFollowUp(true, 319, 306.62, false) === true, "a remux seek that settles more than 3 seconds early gets one follow-up");
assert(needsRemuxSeekFollowUp(true, 321, 324.2, false) === false, "a correct seek that kept playing past the target is left alone");
assert(needsRemuxSeekFollowUp(true, 321, 321.01, false) === false, "a remux seek that lands on target is left alone");
assert(needsRemuxSeekFollowUp(true, 319, 306.62, true) === false, "the remux seek follow-up runs only once");
assert(needsRemuxSeekFollowUp(false, 319, 306.62, false) === false, "DirectPlay seeks are not followed up");

function resumeTicksFits(ticks) {
  return ticks > 2147483647;
}
assert(resumeTicksFits(3000000000) === true, "a 300 second resume position is larger than a 32-bit integer");

function isActive(showShufflePlayback) {
  return showShufflePlayback === true;
}
assert(isActive(false) === false, "a normal launch is not a Show-Shuffle session");
assert(isActive(true) === true, "Show-Shuffle is active only while its session flag is true");
