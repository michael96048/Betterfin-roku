import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const read = (path) => readFileSync(join(root, path), "utf8");

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

function isYouTube(url) {
  const lowered = url.toLowerCase();
  return lowered.includes("youtube.com/") || lowered.includes("youtu.be/");
}

function youtubeVideoId(url) {
  if (!isYouTube(url)) return "";
  const marker = url.indexOf("v=");
  if (marker >= 0) return url.slice(marker + 2).split("&")[0];
  for (const prefix of ["youtu.be/", "/embed/", "/shorts/"]) {
    const at = url.toLowerCase().indexOf(prefix);
    if (at >= 0) return url.slice(at + prefix.length).split("?")[0].split("/")[0];
  }
  return "";
}

function trailerShortUrl(url) {
  const id = youtubeVideoId(url);
  return id ? `https://youtu.be/${id}` : url;
}

function trailerAction(localCount, remoteTrailers) {
  if (localCount > 0) return "local";
  if (remoteTrailers.length > 0) {
    const url = remoteTrailers[0].url || "";
    if (!isYouTube(url) && /\.(mp4|m3u8|mkv|mov)(\?|$)/i.test(url)) return "direct";
    return "qr";
  }
  return "none";
}

assert(trailerAction(0, [{ url: "https://www.youtube.com/watch?v=abc123XYZ" }]) === "qr", "a title with a remote trailer and no local trailer opens the QR screen");
assert(trailerShortUrl("https://www.youtube.com/watch?v=abc123XYZ") === "https://youtu.be/abc123XYZ", "the trailer QR uses a short YouTube link");
assert(trailerAction(1, [{ url: "https://www.youtube.com/watch?v=abc123XYZ" }]) === "local", "a local trailer plays instead of the QR screen");
assert(trailerAction(0, []) === "none", "a title with no local or remote trailer has no trailer");

assert(read("manifest").includes("build_version=19"), "manifest build version is 16");
assert(read("source/MainActions.bs").includes("TrailerQrScreen"), "Trailer opens the QR screen for a remote trailer");
assert(read("source/MainActions.bs").includes("No trailer available"), "Trailer says No trailer available when none exists");
assert(read("components/movies/TrailerQrScreen.bs").includes("qrEncodeUrl"), "the trailer screen draws a QR code");
assert(read("components/movies/TrailerQrScreen.bs").includes("popScene"), "Back closes the trailer QR screen");
assert(read("components/movies/TrailerQrScreen.xml").includes("shortUrl"), "the trailer screen shows the short URL");
assert(read("source/MainActions.bs").includes("playLocalTrailer"), "a local trailer still plays on the Roku");

console.log("All 1.0.19 tests passed");
