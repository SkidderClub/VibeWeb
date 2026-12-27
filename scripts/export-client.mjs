// Turns the module list exported by the game into the playground's data/client.json.
// Usage: node scripts/export-client.mjs <client-raw.json> <vibe commit> [version]
import { readFile, writeFile } from "node:fs/promises";

const CATEGORIES = [
  "Combat",
  "Visual",
  "Movement",
  "World",
  "SMP",
  "Crystal PVP",
  "Meme",
  "Client",
];
const [file, sha, version = "1.0.0"] = process.argv.slice(2);
if (!file || !/^[a-f0-9]{40}$/.test(sha || ""))
  throw new Error(
    "Usage: node scripts/export-client.mjs <client-raw.json> <vibe commit> [version]",
  );
const raw = JSON.parse(await readFile(file, "utf8"));
const modules = raw.modules.map((module) => ({
  ...module,
  category: module.category.toUpperCase(),
  // The test that exports the list always switches Discord off first.
  enabled: module.enabled || module.name === "Discord Rich Presence",
  // Phone scores and camera poses are saved data, not settings.
  settings: module.settings.filter(
    (setting) =>
      (setting.condition !== "false" ||
        !["Phone", "Freecam"].includes(module.name)) &&
      // Key actions have no value to show.
      !(setting.type === "mode" && !setting.options.length),
  ),
}));
const data = {
  schemaVersion: 2,
  repository: "SkidderClub/Vibe",
  sha,
  generatedAt: new Date().toISOString(),
  version,
  categories: CATEGORIES.map((name) => ({ id: name.toUpperCase(), name })),
  modules,
  settingCount: modules.reduce((n, module) => n + module.settings.length, 0),
};
await writeFile("data/client.json", JSON.stringify(data) + "\n");
console.log(
  `Vibe ${version}: ${modules.length} modules, ${data.settingCount} settings (${sha.slice(0, 7)})`,
);
