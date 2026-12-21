const fs = require("node:fs");
const path = require("node:path");

require("ts-node/register/transpile-only");

const { ITEMS } = require("../../src/lib/content.ts");
if (!Array.isArray(ITEMS) || ITEMS.length === 0) {
  throw new Error("The authored item catalog could not be loaded.");
}
const ids = ITEMS.map((item) => item.id);
if (new Set(ids).size !== ids.length) {
  throw new Error("The authored item catalog contains duplicate item IDs.");
}
const outputPath = path.join(__dirname, "../src/catalog/item-catalog.generated.ts");
fs.mkdirSync(path.dirname(outputPath), { recursive: true });
const itemJson = JSON.stringify(ITEMS);
const generated = [
  "/* Generated from ../../src/lib/content.ts. Do not edit by hand. */",
  "export type ServerAuthoredItemDefinition = {",
  "  id: string;",
  "  name: string;",
  "  type: string;",
  "  slot?: string;",
  "  questItem?: boolean;",
  "  legalStatus?: string;",
  "  effects?: { heal?: number; healPercent?: number; tempItemStat?: string; tempStrength?: number; statBoost?: Record<string, number> };",
  "};",
  `export const ITEMS = JSON.parse(${JSON.stringify(itemJson)}) as ServerAuthoredItemDefinition[];`,
  "",
].join("\n");
fs.writeFileSync(outputPath, generated, "utf8");
process.stdout.write(`Generated server item catalog from the authored source: ${ITEMS.length} unique items.\n`);
