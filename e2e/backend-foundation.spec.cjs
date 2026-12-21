const { test, expect } = require("@playwright/test");
const { randomUUID } = require("node:crypto");
const { PrismaClient } = require("../server/node_modules/@prisma/client");
const { STAT_IDS } = require("../server/dist/catalog/item-catalog.generated");

test("browser API flow: authenticated player read, equip command and idempotent retry", async ({ page }) => {
  const db = new PrismaClient();
  const email = `browser-${randomUUID()}@example.test`;
  let userId;
  try {
    const register = await page.request.post("http://127.0.0.1:4000/api/auth/register", {
      headers: { origin: "http://127.0.0.1:3000" },
      data: { email, password: "AIMORPG-Browser-Password-123!", displayName: "Browser Tester" },
    });
    expect(register.status()).toBe(201);

    const user = await db.user.findUnique({ where: { email }, select: { id: true } });
    expect(user).not.toBeNull();
    userId = user.id;
    const player = await db.playerCharacter.create({
      data: {
        ownerId: user.id,
        name: "Browser Hero",
        baseStats: Object.fromEntries(STAT_IDS.map((id) => [id, 5])),
      },
    });
    const itemInstanceId = randomUUID();
    await db.itemInstance.create({
      data: {
        id: itemInstanceId,
        playerId: player.id,
        itemId: "militiaBlade",
        location: "INVENTORY",
        updatedAt: new Date(),
      },
    });

    await page.goto("/");
    await expect(page.getByRole("button", { name: "Városrészek", exact: true })).toBeVisible();

    const result = await page.evaluate(async ({ playerId, itemInstanceId, commandId }) => {
      const api = "http://127.0.0.1:4000/api";
      const playersResponse = await fetch(`${api}/game/players`, { credentials: "include" });
      const players = await playersResponse.json();
      const inventoryResponse = await fetch(`${api}/game/players/${playerId}/inventory`, { credentials: "include" });
      const inventory = await inventoryResponse.json();
      const command = {
        commandId,
        expectedPlayerVersion: 1,
        payload: { itemInstanceId, slot: "weapon" },
      };
      const firstResponse = await fetch(`${api}/game/players/${playerId}/commands/equipment/equip`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(command),
      });
      const first = await firstResponse.json();
      const replayResponse = await fetch(`${api}/game/players/${playerId}/commands/equipment/equip`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(command),
      });
      const replay = await replayResponse.json();
      const equipmentResponse = await fetch(`${api}/game/players/${playerId}/equipment`, { credentials: "include" });
      const equipment = await equipmentResponse.json();
      return {
        playersStatus: playersResponse.status,
        playerCount: players.players.length,
        inventoryStatus: inventoryResponse.status,
        inventoryCount: inventory.items.length,
        firstStatus: firstResponse.status,
        firstVersion: first.playerVersion,
        replayStatus: replayResponse.status,
        replayed: replay.replayed,
        replayVersion: replay.playerVersion,
        equippedId: equipment.equipment.weapon.id,
      };
    }, { playerId: player.id, itemInstanceId, commandId: randomUUID() });

    expect(result.playersStatus).toBe(200);
    expect(result.playerCount).toBe(1);
    expect(result.inventoryStatus).toBe(200);
    expect(result.inventoryCount).toBe(1);
    expect(result.firstStatus).toBe(200);
    expect(result.firstVersion).toBe(2);
    expect(result.replayStatus).toBe(200);
    expect(result.replayed).toBe(true);
    expect(result.replayVersion).toBe(2);
    expect(result.equippedId).toBe(itemInstanceId);
  } finally {
    if (userId) await db.user.delete({ where: { id: userId } }).catch(() => undefined);
    await db.$disconnect();
  }
});
