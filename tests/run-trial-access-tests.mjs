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

function decideAccess(input) {
  const settings = migrateLegacy({ ...input.settings });
  const legacy = settings["betterfin.legacyUnlocked"] === "true";
  const purchased = settings["betterfin.purchased"] === "true";
  if (legacy || purchased || input.serverStatus === "unlocked" || input.serverStatus === "trial_active") return "allow";
  if (input.trialActive && input.serverStatus !== "trial_expired") return "allow";

  if (input.catalogChecked && !input.productAvailable) return "allow";
  return "paywall";
}

const legacySettings = applyPurchaseCheck({ "betterfin.unlocked": "true" }, true, false);
assert(legacySettings["betterfin.legacyUnlocked"] === "true", "a redeemed unlock migrates to the legacy flag");
assert(legacySettings["betterfin.unlocked"] === "true", "migration leaves the original unlock setting in place");
assert(decideAccess({ settings: legacySettings, trialActive: false, serverStatus: "", catalogChecked: true, productAvailable: true }) === "allow", "a legacy unlock still grants access after Roku reports the product is not owned");

const purchasedSettings = applyPurchaseCheck({ "betterfin.purchased": "true" }, true, false);
assert(purchasedSettings["betterfin.purchased"] === "false", "a missing Roku purchase clears only the purchase flag");
assert(purchasedSettings["betterfin.legacyUnlocked"] !== "true", "clearing a purchase does not create a legacy unlock");
assert(decideAccess({ settings: purchasedSettings, trialActive: false, serverStatus: "", catalogChecked: true, productAvailable: true }) === "paywall", "a refunded purchase with an expired trial shows the paywall when the product exists");

assert(decideAccess({ settings: {}, trialActive: false, serverStatus: "unlocked", catalogChecked: true, productAvailable: true }) === "allow", "a server unlocked status grants access");
assert(decideAccess({ settings: {}, trialActive: false, serverStatus: "trial_active", catalogChecked: true, productAvailable: true }) === "allow", "an active server trial grants access");
assert(decideAccess({ settings: {}, trialActive: true, serverStatus: "", catalogChecked: true, productAvailable: true }) === "allow", "an active local trial grants access");
assert(decideAccess({ settings: {}, trialActive: false, serverStatus: "trial_expired", catalogChecked: true, productAvailable: false }) === "allow", "a successful catalog without betterfin_lifetime lets the user in");
assert(decideAccess({ settings: {}, trialActive: false, serverStatus: "trial_expired", catalogChecked: true, productAvailable: true }) === "paywall", "the paywall shows only when the product exists and the trial has expired");
assert(decideAccess({ settings: {}, trialActive: false, serverStatus: "", catalogChecked: false, productAvailable: false }) === "paywall", "a failed catalog request falls back to the expired-trial paywall");
assert(decideAccess({ settings: {}, trialActive: true, serverStatus: "", catalogChecked: false, productAvailable: false }) === "allow", "a failed catalog request still allows an active trial");

const trialSource = read("source/utils/betterfinTrial.bs");
assert(trialSource.includes('const KEY_LEGACY = "betterfin.legacyUnlocked"'), "legacy unlocks use their own setting");
assert(trialSource.includes('const KEY_PURCHASED = "betterfin.purchased"'), "Roku Pay purchases use their own setting");
assert(trialSource.includes("migrateLegacyUnlock()"), "the first 0.9.4 run migrates the old unlock flag");
assert(trialSource.includes("clearPurchased()"), "a missing purchase clears the purchase flag");
assert(!trialSource.includes("clearUnlocked()"), "a Roku Pay check never clears the legacy unlock");
assert(trialSource.includes("betterfin_lifetime is not in the catalog for this channel"), "a missing catalog product is logged");
assert(trialSource.includes("if not paywallAllowed() then return true"), "a channel without the product does not show the paywall");
assert(read("source/utils/rokuPay.bs").includes("function rokuPayCatalogCheck()"), "the catalog check reports whether the product exists");
