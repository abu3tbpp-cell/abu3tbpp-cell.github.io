/**
 * One-shot seed of inventory_cache from a prior successful JSON export.
 * Avoids repeating paid X Owned Reads after a successful fetch already happened.
 *
 * Usage: node scripts/seed-inventory-cache.mjs /path/to/inventory.json
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const file = process.argv[2];
if (!file) {
  console.error("usage: node scripts/seed-inventory-cache.mjs <inventory.json>");
  process.exit(1);
}

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);

const raw = JSON.parse(await readFile(file, "utf8"));
if (raw.sampleData || raw.liveBlocked) {
  console.error("refusing to seed blocked/sample payload");
  process.exit(1);
}

const { saveInventoryCache } = await import("../lib/inventory-cache.js");
const count = await saveInventoryCache("owner:selfhost", raw);
console.log(`seeded inventory_cache for owner:selfhost item_count=${count}`);
process.exit(0);
