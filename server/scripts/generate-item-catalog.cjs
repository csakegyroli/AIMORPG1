const fs = require("node:fs");
const path = require("node:path");

require("ts-node/register/transpile-only");

const content = require("../../src/lib/content.ts");
const { ITEMS, STAT_DEFINITIONS } = content;
if (!Array.isArray(ITEMS) || ITEMS.length === 0) {
  throw new Error("The authored item catalog could not be loaded.");
}
const ids = ITEMS.map((item) => item.id);
if (new Set(ids).size !== ids.length) {
  throw new Error("The authored item catalog contains duplicate item IDs.");
}
const outputDir = path.join(__dirname, "../src/catalog");
fs.mkdirSync(outputDir, { recursive: true });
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
  `export const STAT_IDS = ${JSON.stringify(STAT_DEFINITIONS.map((entry) => entry.id))} as const;`,
  "",
].join("\n");
fs.writeFileSync(path.join(outputDir, "item-catalog.generated.ts"), generated, "utf8");

const shipmentSource = fs.readFileSync(path.join(__dirname, "../../src/lib/shipmentService.ts"), "utf8");
const shipmentOutput = path.join(__dirname, "../src/legacy-import/shipment-migration.generated.ts");
fs.mkdirSync(path.dirname(shipmentOutput), { recursive: true });
fs.writeFileSync(shipmentOutput, [
  "/* Generated verbatim from ../../src/lib/shipmentService.ts. Do not edit by hand. */",
  shipmentSource,
].join("\n"), "utf8");

process.stdout.write(`Generated server item catalog from the authored source: ${ITEMS.length} unique items; ${STAT_DEFINITIONS.length} stat IDs; shipment migration adapter copied from canonical source.\n`);
