function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

function playbackStartTicks({ startingPoint, resumeFromSaved, savedTicks, shuffleActive }) {
  if (shuffleActive) return 0;
  if (startingPoint > 0) return startingPoint;
  if (resumeFromSaved && savedTicks > 0) return savedTicks;
  if (startingPoint < 0 && savedTicks > 0) return savedTicks;
  return 0;
}

const saved = 900000000;
assert(playbackStartTicks({ startingPoint: saved, resumeFromSaved: true, savedTicks: saved, shuffleActive: false }) === saved, "Resume uses the saved server position");
assert(playbackStartTicks({ startingPoint: -1, resumeFromSaved: false, savedTicks: saved, shuffleActive: false }) === saved, "an unset start position falls back to the saved server position");
assert(playbackStartTicks({ startingPoint: 0, resumeFromSaved: true, savedTicks: saved, shuffleActive: false }) === saved, "Resume still uses the saved position if the start point was cleared");
assert(playbackStartTicks({ startingPoint: 0, resumeFromSaved: false, savedTicks: saved, shuffleActive: false }) === 0, "Play from beginning stays at the start");
assert(playbackStartTicks({ startingPoint: saved, resumeFromSaved: true, savedTicks: saved, shuffleActive: true }) === 0, "Show-Shuffle does not use the server resume position");

function isActive(showShufflePlayback) {
  return showShufflePlayback === true;
}
assert(isActive(false) === false, "a normal launch is not a Show-Shuffle session");
assert(isActive(true) === true, "Show-Shuffle is active only while its session flag is true");
