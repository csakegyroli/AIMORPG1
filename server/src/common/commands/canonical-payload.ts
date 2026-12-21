import { createHash } from "node:crypto";

function canonicalValue(value: unknown): unknown {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("A command payload csak véges számot tartalmazhat.");
    return Object.is(value, -0) ? 0 : value;
  }
  if (Array.isArray(value)) return value.map(canonicalValue);
  if (typeof value === "object") {
    const source = value as Record<string, unknown>;
    const target: Record<string, unknown> = {};
    for (const key of Object.keys(source).sort()) {
      const entry = source[key];
      if (entry === undefined) throw new TypeError("A command payload nem tartalmazhat undefined mezőt.");
      target[key] = canonicalValue(entry);
    }
    return target;
  }
  throw new TypeError("A command payload nem JSON-kompatibilis értéket tartalmaz.");
}

export function canonicalJson(value: unknown): string {
  return JSON.stringify(canonicalValue(value));
}

export function commandPayloadHash(input: {
  commandType: string;
  playerId: string;
  payload: unknown;
}): string {
  const canonical = canonicalJson({
    commandType: input.commandType,
    playerId: input.playerId,
    payload: input.payload,
  });
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}
