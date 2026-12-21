const test = require("node:test");
const assert = require("node:assert/strict");
const { canonicalJson, commandPayloadHash } = require("../../dist/common/commands/canonical-payload");

test("canonical JSON sorts nested object keys but preserves array order", () => {
  assert.equal(
    canonicalJson({ z: 1, nested: { b: 2, a: 1 }, a: [2, 1] }),
    '{"a":[2,1],"nested":{"a":1,"b":2},"z":1}',
  );
});

test("command hash is independent of object insertion order", () => {
  const left = commandPayloadHash({
    commandType: "inventory.consume",
    playerId: "player-1",
    payload: { itemInstanceId: "item-1", count: 1 },
  });
  const right = commandPayloadHash({
    commandType: "inventory.consume",
    playerId: "player-1",
    payload: { count: 1, itemInstanceId: "item-1" },
  });
  assert.equal(left, right);
  assert.match(left, /^[a-f0-9]{64}$/);
});

test("command hash includes player and command type", () => {
  const base = { commandType: "equipment.equip", playerId: "player-1", payload: { slot: "weapon" } };
  assert.notEqual(commandPayloadHash(base), commandPayloadHash({ ...base, playerId: "player-2" }));
  assert.notEqual(commandPayloadHash(base), commandPayloadHash({ ...base, commandType: "equipment.unequip" }));
});

test("canonical JSON rejects non-finite and undefined payload values", () => {
  assert.throws(() => canonicalJson({ amount: Number.NaN }), TypeError);
  assert.throws(() => canonicalJson({ amount: undefined }), TypeError);
});
