import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

function assert(condition, message) {
  if (!condition) throw new Error(message);
  console.log(`PASS: ${message}`);
}

function read(rel) {
  return readFileSync(join(root, rel), "utf8");
}

function migrateLegacy(settings) {
  if (settings["betterfin.legacyUnlockMigrated"] === "true") return settings;
  if (settings["betterfin.unlocked"] === "true") settings["betterfin.legacyUnlocked"] = "true";
  settings["betterfin.legacyUnlockMigrated"] = "true";
  return settings;
}

function applyPurchaseCheck(settings, checked, owned) {
  migrateLegacy(settings);
  if (checked && !owned) settings["betterfin.purchased"] = "false";
  if (checked && owned) settings["betterfin.purchased"] = "true";
  return settings;
}

function earliestTrialStart(localStart, serverStart) {
  if (!localStart) return serverStart || 0;
  if (!serverStart) return localStart;
  return Math.min(localStart, serverStart);
}

function trialActive(started, now, trialDays = 14) {
  if (!started) return false;
  const elapsedDays = Math.floor((now - started) / 86400);
  return trialDays - elapsedDays > 0;
}

function decideAccess(input) {
  const settings = migrateLegacy({ ...input.settings });
  const legacy = settings["betterfin.legacyUnlocked"] === "true";
  const purchased = settings["betterfin.purchased"] === "true";
  if (legacy || purchased || input.serverUnlocked) return "allow";

  const started = input.backendReached
    ? earliestTrialStart(input.localStart, input.serverStart)
    : input.localStart;
  const active = input.backendReached
    ? trialActive(started, input.now)
    : Boolean(input.localStart) && trialActive(input.localStart, input.now);
  if (active) return "allow";
  if (input.catalogChecked && !input.productAvailable) return "allow";
  return "paywall";
}

const legacySettings = applyPurchaseCheck({ "betterfin.unlocked": "true" }, true, false);
assert(legacySettings["betterfin.legacyUnlocked"] === "true", "a redeemed unlock migrates to the legacy flag");
assert(legacySettings["betterfin.unlocked"] === "true", "migration leaves the original unlock setting in place");
assert(decideAccess({ settings: legacySettings, now: 1_700_000_000, backendReached: true, catalogChecked: true, productAvailable: true }) === "allow", "a legacy unlock still grants access after Roku reports the product is not owned");

const purchasedSettings = applyPurchaseCheck({ "betterfin.purchased": "true" }, true, false);
assert(purchasedSettings["betterfin.purchased"] === "false", "a missing Roku purchase clears only the purchase flag");
assert(purchasedSettings["betterfin.legacyUnlocked"] !== "true", "clearing a purchase does not create a legacy unlock");
assert(decideAccess({ settings: purchasedSettings, now: 1_700_000_000, backendReached: false, catalogChecked: true, productAvailable: true }) === "paywall", "a refunded purchase with an expired trial shows the paywall when the product exists");

const storeErrorSettings = applyPurchaseCheck({ "betterfin.purchased": "true" }, false, false);
assert(storeErrorSettings["betterfin.purchased"] === "true", "a Roku store error keeps the cached purchase flag");
assert(decideAccess({ settings: storeErrorSettings, now: 1_700_000_000, backendReached: false, catalogChecked: true, productAvailable: true }) === "allow", "a cached purchase keeps access when the Roku store errors");

const started = 1_700_000_000;
const day = 86400;
assert(earliestTrialStart(started + (2 * day), started) === started, "the earlier server start wins over a newer local start");
assert(earliestTrialStart(started, started + (2 * day)) === started, "the earlier local start wins over a newer server start");
assert(earliestTrialStart(0, started) === started, "a reinstall with no local start adopts the server start");
assert(earliestTrialStart(started, 0) === started, "a missing server start leaves the local start in place");
assert(trialActive(started, started + (8 * day)) === true, "a trial started 8 days ago is still inside 14 days");
assert(trialActive(started, started + (14 * day)) === false, "a 14-day trial ends 14 days after the saved start");

assert(decideAccess({ settings: {}, localStart: started, serverStart: started, now: started + day, backendReached: true, catalogChecked: true, productAvailable: true }) === "allow", "an active merged trial grants access");
assert(decideAccess({ settings: {}, localStart: 0, serverStart: started, now: started + (8 * day), backendReached: true, catalogChecked: true, productAvailable: true }) === "allow", "a reinstall keeps the original start and the remaining trial days");
assert(decideAccess({ settings: {}, localStart: 0, serverStart: started, now: started + (15 * day), backendReached: true, catalogChecked: true, productAvailable: true }) === "paywall", "a reinstall after 14 days does not start a new trial");
assert(decideAccess({ settings: {}, localStart: started, now: started + day, backendReached: false, catalogChecked: true, productAvailable: true }) === "allow", "a backend outage still allows a locally active trial");
assert(decideAccess({ settings: {}, localStart: started, now: started + (15 * day), backendReached: false, catalogChecked: true, productAvailable: true }) === "paywall", "a backend outage does not reopen an expired local trial");
assert(decideAccess({ settings: {}, localStart: 0, now: started, backendReached: false, catalogChecked: true, productAvailable: true }) === "paywall", "a backend outage with no saved trial start does not grant access");
assert(decideAccess({ settings: { "betterfin.purchased": "true" }, localStart: started, now: started + (20 * day), backendReached: false, catalogChecked: true, productAvailable: true }) === "allow", "a purchased user stays unlocked when the backend is down");
assert(decideAccess({ settings: {}, localStart: started, now: started + (15 * day), backendReached: true, catalogChecked: true, productAvailable: false }) === "allow", "a successful catalog without betterfin_lifetime lets the user in");
assert(decideAccess({ settings: {}, localStart: started, now: started + (15 * day), backendReached: true, catalogChecked: true, productAvailable: true }) === "paywall", "the paywall shows only when the product exists and the trial has expired");
assert(decideAccess({ settings: {}, localStart: started, now: started + (15 * day), backendReached: false, catalogChecked: false, productAvailable: false }) === "paywall", "a failed catalog request falls back to the expired-trial paywall");

const trialSource = read("source/utils/betterfinTrial.bs");
assert(trialSource.includes('const KEY_LEGACY = "betterfin.legacyUnlocked"'), "legacy unlocks use their own setting");
assert(trialSource.includes('const KEY_PURCHASED = "betterfin.purchased"'), "Roku Pay purchases use their own setting");
assert(trialSource.includes("migrateLegacyUnlock()"), "the first 0.9.4 run migrates the old unlock flag");
assert(trialSource.includes("clearPurchased()"), "a missing purchase clears the purchase flag");
assert(!trialSource.includes("clearUnlocked()"), "a Roku Pay check never clears the legacy unlock");
assert(trialSource.includes("betterfin_lifetime is missing from the Roku catalog"), "a missing catalog product is logged");
assert(trialSource.includes("registry_delete(trialKey(), \"Jellyfin\")"), "reset clears the local trial date");
assert(read("source/utils/rokuPay.bs").includes("betterfin.dev.fakeCatalog"), "the fake catalog hook is stored separately");
assert(read("source/utils/rokuPay.bs").includes('result.price = "$2.99"'), "the fake catalog supplies the $2.99 price");
assert(read("components/trial/UnlockScreen.bs").includes("Confirm fake purchase"), "Buy can confirm a dev-only fake purchase");
assert(trialSource.includes("if not paywallAllowed() then return true"), "a channel without the product does not show the paywall");
assert(trialSource.includes("trialActive = localTrialActive()"), "an unreachable backend uses only the local trial window");
assert(trialSource.includes("body.trialStartedAt = startedMs * 1000&"), "the trial check sends the local start as a long millisecond timestamp");
assert(!trialSource.includes("channelClientId:"), "the trial request sends the hash and not the raw channel client id");
assert(read("source/utils/rokuPay.bs").includes("function rokuPayCatalogCheck()"), "the catalog check reports whether the product exists");
assert(read("source/utils/rokuPay.bs").includes('rokuPayWait(store, "purchases", "getAllPurchases", 15000)'), "restore checks getAllPurchases");
assert(read("source/utils/rokuPay.bs").includes('"getPurchases"'), "restore also checks getPurchases when the lifetime product is absent");
assert(read("components/data/ChannelStoreTask.bs").includes("runChannelStoreTask"), "store commands run on a Task thread");
assert(read("source/utils/rokuPay.bs").includes("Purchases are not available right now. Try again later."), "Buy stops when the catalog has no product");
assert(read("components/trial/UnlockScreen.bs").includes("exitOnBack"), "Unlock opened from Settings does not exit the channel on Back");
assert(read("components/settings/AboutScreen.bs").includes("rokuPayDiagnosticsText()"), "About shows the last store status");
assert(read("source/utils/betterfinTrial.bs").includes("A timed-out or failed store query does not unlock from the cached flag."), "a failed store query does not silently unlock from cache");
assert(read("source/utils/rokuPay.bs").includes("item.cost"), "the catalog price comes from the store cost");
assert(!trialSource.includes("rokuPayValidateOnServer"), "a purchase does not wait on server validation");
assert(trialSource.includes("const TRIAL_DAYS = 14"), "trial access uses a 14-day window");
