const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { PrismaClient } = require("@prisma/client");
const { UnprocessableEntityException } = require("@nestjs/common");
const { CommandExecutorService } = require("../../dist/common/commands/command-executor.service");
const { PlayerOwnershipService } = require("../../dist/players/player-ownership.service");
const { EconomyService } = require("../../dist/economy/economy.service");
const { ItemCatalogService } = require("../../dist/catalog/item-catalog.service");
const { LegacyImportService } = require("../../dist/legacy-import/legacy-import.service");
const { EquipmentService } = require("../../dist/equipment/equipment.service");
const { STAT_IDS } = require("../../dist/catalog/item-catalog.generated");

const prisma = new PrismaClient();
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function createFixture() {
  const user = await prisma.user.create({
    data: {
      email: `b01-${randomUUID()}@example.test`,
      passwordHash: "integration-test-only",
      displayName: "B0.1 Test",
    },
    select: { id: true },
  });
  const player = await prisma.playerCharacter.create({
    data: {
      ownerId: user.id,
      name: "Integration Tester",
      baseStats: Object.fromEntries(STAT_IDS.map((id) => [id, 5])),
    },
    select: { id: true, ownerId: true, version: true },
  });
  const now = new Date();
  await prisma.currencyAccount.createMany({
    data: [
      { playerId: player.id, currency: "GOLD", balance: 0, version: 1, createdAt: now, updatedAt: now },
      { playerId: player.id, currency: "DIAMOND", balance: 0, version: 1, createdAt: now, updatedAt: now },
    ],
  });
  const ownership = new PlayerOwnershipService(prisma);
  const commands = new CommandExecutorService(prisma, ownership);
  const catalog = new ItemCatalogService();
  return {
    userId: user.id,
    playerId: player.id,
    ownerId: user.id,
    ownership,
    commands,
    economy: new EconomyService(prisma, ownership),
    equipment: new EquipmentService(prisma, ownership, commands, catalog),
  };
}

async function waitForPostgresLock(fragment) {
  for (let attempt = 0; attempt < 30; attempt += 1) {
    const pattern = `%${fragment}%`;
    const rows = await prisma.$queryRaw`SELECT pid FROM pg_stat_activity WHERE datname = current_database() AND wait_event_type = 'Lock' AND query ILIKE ${pattern} AND pid <> pg_backend_pid()`;
    if (rows.length > 0) return true;
    await delay(50);
  }
  return false;
}
async function cleanup(fixture) {
  if (fixture?.userId) await prisma.user.delete({ where: { id: fixture.userId } }).catch(() => undefined);
}

function success(data = {}) {
  return {
    outcome: { status: "success", code: "TEST_OK", message: "ok" },
    data,
  };
}

function statusOf(error) {
  return typeof error?.getStatus === "function" ? error.getStatus() : undefined;
}

test("PG-01 CAS: két külön command közül pontosan egy nyer azonos expectedPlayerVersion mellett", async () => {
  const f = await createFixture();
  const secondClient = new PrismaClient();
  await secondClient.$connect();
  try {
    const secondOwnership = new PlayerOwnershipService(secondClient);
    const secondExecutor = new CommandExecutorService(secondClient, secondOwnership);
    let enteredResolve;
    let releaseResolve;
    const entered = new Promise((resolve) => { enteredResolve = resolve; });
    const gate = new Promise((resolve) => { releaseResolve = resolve; });
    let secondHandlerCalled = false;

    const first = f.commands.execute({
      playerId: f.playerId, ownerId: f.ownerId, commandId: randomUUID(), commandType: "test.cas.first",
      expectedPlayerVersion: 1, payload: { value: 1 },
      handler: async (tx) => {
        await tx.playerCharacter.update({ where: { id: f.playerId }, data: { xp: { increment: 1 } } });
        enteredResolve();
        await gate;
        return success();
      },
    });
    await entered;

    const second = secondExecutor.execute({
      playerId: f.playerId, ownerId: f.ownerId, commandId: randomUUID(), commandType: "test.cas.second",
      expectedPlayerVersion: 1, payload: { value: 2 },
      handler: async () => {
        secondHandlerCalled = true;
        return success();
      },
    });
    await delay(120);
    releaseResolve();

    const firstResult = await first;
    let secondError;
    try { await second; } catch (error) { secondError = error; }
    assert.equal(firstResult.playerVersion, 2);
    assert.equal(statusOf(secondError), 409);
    assert.equal(secondHandlerCalled, false);
    const player = await prisma.playerCharacter.findUnique({ where: { id: f.playerId } });
    assert.equal(player.version, 2);
    assert.equal(player.xp, 1);
    assert.equal(await prisma.idempotencyRecord.count({ where: { playerId: f.playerId } }), 1);
  } finally {
    await secondClient.$disconnect();
    await cleanup(f);
  }
});


test("PG-02 concurrent debit: azonos verzió mellett egy debit commitol, egy konfliktus", async () => {
  const f = await createFixture();
  const secondClient = new PrismaClient();
  await secondClient.$connect();
  try {
    await prisma.currencyAccount.update({
      where: { playerId_currency: { playerId: f.playerId, currency: "GOLD" } },
      data: { balance: 50 },
    });
    const ownership2 = new PlayerOwnershipService(secondClient);
    const economy2 = new EconomyService(secondClient, ownership2);
    const commands2 = new CommandExecutorService(secondClient, ownership2);
    const runDebit = (commands, economy) => commands.execute({
      playerId: f.playerId, ownerId: f.ownerId, commandId: randomUUID(), commandType: "test.concurrent-debit",
      expectedPlayerVersion: 1, payload: { amount: 30 },
      handler: async (tx, context, payload) => {
        const balance = await economy.debit(tx, {
          playerId: context.playerId, currency: "GOLD", amount: payload.amount,
          reasonCode: "PG02_DEBIT", commandId: context.commandId,
        });
        return success({ balance });
      },
    });
    const results = await Promise.allSettled([runDebit(f.commands, f.economy), runDebit(commands2, economy2)]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    const rejected = results.find((result) => result.status === "rejected");
    assert.equal(statusOf(rejected.reason), 409);
    const account = await prisma.currencyAccount.findUnique({
      where: { playerId_currency: { playerId: f.playerId, currency: "GOLD" } },
    });
    assert.equal(account.balance, 20);
    assert.equal(await prisma.currencyLedgerEntry.count({ where: { playerId: f.playerId, currency: "GOLD" } }), 1);
    const player = await prisma.playerCharacter.findUnique({ where: { id: f.playerId } });
    assert.equal(player.version, 2);
  } finally {
    await secondClient.$disconnect();
    await cleanup(f);
  }
});

test("PG-03 concurrent equip to the same slot has exactly one winner", async () => {
  const f = await createFixture();
  const secondClient = new PrismaClient();
  await secondClient.$connect();
  try {
    const now = new Date();
    const firstItemId = randomUUID();
    const secondItemId = randomUUID();
    await prisma.itemInstance.createMany({
      data: [
        { id: firstItemId, playerId: f.playerId, itemId: "militiaBlade", location: "INVENTORY", createdAt: now, updatedAt: now },
        { id: secondItemId, playerId: f.playerId, itemId: "militiaBlade", location: "INVENTORY", createdAt: now, updatedAt: now },
      ],
    });
    const ownership2 = new PlayerOwnershipService(secondClient);
    const commands2 = new CommandExecutorService(secondClient, ownership2);
    const equipment2 = new EquipmentService(secondClient, ownership2, commands2, new ItemCatalogService());
    const results = await Promise.allSettled([
      f.equipment.equip({ playerId: f.playerId, ownerId: f.ownerId, commandId: randomUUID(), expectedPlayerVersion: 1, itemInstanceId: firstItemId, slot: "weapon" }),
      equipment2.equip({ playerId: f.playerId, ownerId: f.ownerId, commandId: randomUUID(), expectedPlayerVersion: 1, itemInstanceId: secondItemId, slot: "weapon" }),
    ]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(statusOf(results.find((result) => result.status === "rejected").reason), 409);
    assert.equal(await prisma.itemInstance.count({ where: { playerId: f.playerId, location: "EQUIPPED", equippedSlot: "weapon" } }), 1);
    assert.equal(await prisma.itemInstance.count({ where: { playerId: f.playerId, location: "INVENTORY" } }), 1);
    assert.equal((await prisma.playerCharacter.findUnique({ where: { id: f.playerId } })).version, 2);
  } finally {
    await secondClient.$disconnect();
    await cleanup(f);
  }
});

test("PG-04 shared PlayerCharacter version serializes different equipment slots too", async () => {
  const f = await createFixture();
  const secondClient = new PrismaClient();
  await secondClient.$connect();
  try {
    const now = new Date();
    const weaponId = randomUUID();
    const shieldId = randomUUID();
    await prisma.itemInstance.createMany({
      data: [
        { id: weaponId, playerId: f.playerId, itemId: "militiaBlade", location: "INVENTORY", createdAt: now, updatedAt: now },
        { id: shieldId, playerId: f.playerId, itemId: "oakShield", location: "INVENTORY", createdAt: now, updatedAt: now },
      ],
    });
    const ownership2 = new PlayerOwnershipService(secondClient);
    const commands2 = new CommandExecutorService(secondClient, ownership2);
    const equipment2 = new EquipmentService(secondClient, ownership2, commands2, new ItemCatalogService());
    const results = await Promise.allSettled([
      f.equipment.equip({ playerId: f.playerId, ownerId: f.ownerId, commandId: randomUUID(), expectedPlayerVersion: 1, itemInstanceId: weaponId, slot: "weapon" }),
      equipment2.equip({ playerId: f.playerId, ownerId: f.ownerId, commandId: randomUUID(), expectedPlayerVersion: 1, itemInstanceId: shieldId, slot: "shield" }),
    ]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(statusOf(results.find((result) => result.status === "rejected").reason), 409);
    assert.equal(await prisma.itemInstance.count({ where: { playerId: f.playerId, location: "EQUIPPED" } }), 1);
    assert.equal((await prisma.playerCharacter.findUnique({ where: { id: f.playerId } })).version, 2);
  } finally {
    await secondClient.$disconnect();
    await cleanup(f);
  }
});

test("PG-05 mixed economy and equipment commands share one CAS version", async () => {
  const f = await createFixture();
  const secondClient = new PrismaClient();
  await secondClient.$connect();
  try {
    await prisma.currencyAccount.update({
      where: { playerId_currency: { playerId: f.playerId, currency: "GOLD" } },
      data: { balance: 100 },
    });
    const itemId = randomUUID();
    await prisma.itemInstance.create({
      data: { id: itemId, playerId: f.playerId, itemId: "militiaBlade", location: "INVENTORY", updatedAt: new Date() },
    });
    const ownership2 = new PlayerOwnershipService(secondClient);
    const commands2 = new CommandExecutorService(secondClient, ownership2);
    const economy2 = new EconomyService(secondClient, ownership2);
    const equipment2 = new EquipmentService(secondClient, ownership2, commands2, new ItemCatalogService());
    const debit = f.commands.execute({
      playerId: f.playerId, ownerId: f.ownerId, commandId: randomUUID(), commandType: "test.mixed-debit",
      expectedPlayerVersion: 1, payload: { amount: 30 },
      handler: async (tx, context, payload) => {
        const balance = await f.economy.debit(tx, {
          playerId: context.playerId, currency: "GOLD", amount: payload.amount,
          reasonCode: "PG05_DEBIT", commandId: context.commandId,
        });
        return success({ balance });
      },
    });
    const equip = equipment2.equip({
      playerId: f.playerId, ownerId: f.ownerId, commandId: randomUUID(), expectedPlayerVersion: 1,
      itemInstanceId: itemId, slot: "weapon",
    });
    const results = await Promise.allSettled([debit, equip]);
    assert.equal(results.filter((result) => result.status === "fulfilled").length, 1);
    assert.equal(statusOf(results.find((result) => result.status === "rejected").reason), 409);
    assert.equal((await prisma.playerCharacter.findUnique({ where: { id: f.playerId } })).version, 2);
    const account = await prisma.currencyAccount.findUnique({
      where: { playerId_currency: { playerId: f.playerId, currency: "GOLD" } },
    });
    const item = await prisma.itemInstance.findUnique({ where: { id: itemId } });
    assert.ok((account.balance === 70 && item.location === "INVENTORY") || (account.balance === 100 && item.location === "EQUIPPED"));
  } finally {
    await secondClient.$disconnect();
    await cleanup(f);
  }
});

test("PG-06 duplicate command race: a második kapcsolat committed eredményt replayel CAS nélkül", async () => {
  const f = await createFixture();
  const secondClient = new PrismaClient();
  await secondClient.$connect();
  let releaseResolve;
  try {
    const secondOwnership = new PlayerOwnershipService(secondClient);
    const secondExecutor = new CommandExecutorService(secondClient, secondOwnership);
    const secondEconomy = new EconomyService(secondClient, secondOwnership);
    const commandId = randomUUID();
    let enteredResolve;
    const entered = new Promise((resolve) => { enteredResolve = resolve; });
    const gate = new Promise((resolve) => { releaseResolve = resolve; });
    let secondHandlerCalled = false;

    const first = f.commands.execute({
      playerId: f.playerId, ownerId: f.ownerId, commandId, commandType: "test.duplicate",
      expectedPlayerVersion: 1, payload: { amount: 10 },
      handler: async (tx, context, payload) => {
        await secondEconomy.credit(tx, {
          playerId: context.playerId, currency: "GOLD", amount: payload.amount,
          reasonCode: "PG06_TEST", commandId: context.commandId,
        });
        enteredResolve();
        await gate;
        return success({ balance: 10 });
      },
    });
    await entered;

    let secondSettled = false;
    const second = secondExecutor.execute({
      playerId: f.playerId, ownerId: f.ownerId, commandId, commandType: "test.duplicate",
      expectedPlayerVersion: 1, payload: { amount: 10 },
      handler: async () => {
        secondHandlerCalled = true;
        return success({ balance: -1 });
      },
    }).finally(() => { secondSettled = true; });

    const uniqueWaitObserved = await waitForPostgresLock("IdempotencyRecord");
    assert.equal(uniqueWaitObserved, true, "the second PostgreSQL connection must wait on the idempotency unique index");
    assert.equal(secondSettled, false, "the second request must not finish before the first transaction commits");
    releaseResolve();

    const [firstResult, secondResult] = await Promise.all([first, second]);
    assert.equal(firstResult.replayed, false);
    assert.equal(secondResult.replayed, true);
    assert.equal(secondResult.playerVersion, 2);
    assert.equal(secondHandlerCalled, false);
    assert.equal(await prisma.idempotencyRecord.count({ where: { playerId: f.playerId, commandId } }), 1);
    assert.equal(await prisma.currencyLedgerEntry.count({ where: { playerId: f.playerId, commandId } }), 1);
    const account = await prisma.currencyAccount.findUnique({
      where: { playerId_currency: { playerId: f.playerId, currency: "GOLD" } },
    });
    assert.equal(account.balance, 10);
    const player = await prisma.playerCharacter.findUnique({ where: { id: f.playerId } });
    assert.equal(player.version, 2);
  } finally {
    if (releaseResolve) releaseResolve();
    await secondClient.$disconnect();
    await cleanup(f);
  }
});

test("PG-07 ugyanazon commandId eltérő payload esetén collision", async () => {
  const f = await createFixture();
  try {
    const commandId = randomUUID();
    await f.commands.execute({
      playerId: f.playerId, ownerId: f.ownerId, commandId, commandType: "test.collision",
      expectedPlayerVersion: 1, payload: { value: 1 }, handler: async () => success(),
    });
    await assert.rejects(
      f.commands.execute({
        playerId: f.playerId, ownerId: f.ownerId, commandId, commandType: "test.collision",
        expectedPlayerVersion: 1, payload: { value: 2 }, handler: async () => success(),
      }),
      (error) => statusOf(error) === 409 && error.getResponse().code === "COMMAND_ID_COLLISION",
    );
    await assert.rejects(
      f.commands.execute({
        playerId: f.playerId, ownerId: f.ownerId, commandId, commandType: "test.collision.other",
        expectedPlayerVersion: 1, payload: { value: 1 },
        handler: async () => { throw new Error("commandType collision must not call the handler"); },
      }),
      (error) => statusOf(error) === 409 && error.getResponse().code === "COMMAND_ID_COLLISION",
    );
    const player = await prisma.playerCharacter.findUnique({ where: { id: f.playerId } });
    assert.equal(player.version, 2);
    assert.equal(await prisma.idempotencyRecord.count({ where: { playerId: f.playerId } }), 1);
  } finally {
    await cleanup(f);
  }
});

test("PG-08 nem commitolt precondition failure teljesen rollbackeli a CAS-t és idempotency-t", async () => {
  const f = await createFixture();
  try {
    const commandId = randomUUID();
    await assert.rejects(f.commands.execute({
      playerId: f.playerId, ownerId: f.ownerId, commandId, commandType: "test.rollback",
      expectedPlayerVersion: 1, payload: { value: 1 },
      handler: async (tx) => {
        await tx.playerCharacter.update({ where: { id: f.playerId }, data: { xp: 99 } });
        throw new UnprocessableEntityException({ code: "TEST_PRECONDITION_FAILED" });
      },
    }), (error) => statusOf(error) === 422);
    const player = await prisma.playerCharacter.findUnique({ where: { id: f.playerId } });
    assert.equal(player.version, 1);
    assert.equal(player.xp, 0);
    assert.equal(await prisma.idempotencyRecord.count({ where: { playerId: f.playerId, commandId } }), 0);
  } finally {
    await cleanup(f);
  }
});

test("PG-09 commitolt domain failure egyszer emeli a verziót és replayelhető", async () => {
  const f = await createFixture();
  try {
    const commandId = randomUUID();
    const input = {
      playerId: f.playerId, ownerId: f.ownerId, commandId, commandType: "test.committed-failure",
      expectedPlayerVersion: 1, payload: { reason: "closed" },
    };
    const first = await f.commands.execute({
      ...input,
      handler: async () => ({
        outcome: { status: "failure", code: "SERVICE_CLOSED", message: "closed" },
        data: { accepted: false },
      }),
    });
    const replay = await f.commands.execute({
      ...input,
      handler: async () => { throw new Error("replay must not call the domain handler"); },
    });
    assert.equal(first.outcome.status, "failure");
    assert.equal(first.replayed, false);
    assert.equal(replay.replayed, true);
    assert.equal(replay.playerVersion, 2);
    const player = await prisma.playerCharacter.findUnique({ where: { id: f.playerId } });
    assert.equal(player.version, 2);
    assert.equal(await prisma.idempotencyRecord.count({ where: { playerId: f.playerId, commandId } }), 1);
  } finally {
    await cleanup(f);
  }
});

test("PG-10 domain write és ledger rollback együtt történik", async () => {
  const f = await createFixture();
  try {
    const commandId = randomUUID();
    await assert.rejects(f.commands.execute({
      playerId: f.playerId, ownerId: f.ownerId, commandId, commandType: "test.atomicity",
      expectedPlayerVersion: 1, payload: { amount: 20 },
      handler: async (tx, context, payload) => {
        await f.economy.credit(tx, {
          playerId: context.playerId, currency: "GOLD", amount: payload.amount,
          reasonCode: "PG10_TEST", commandId: context.commandId,
        });
        throw new UnprocessableEntityException({ code: "ROLLBACK_AFTER_LEDGER" });
      },
    }), (error) => statusOf(error) === 422);
    const account = await prisma.currencyAccount.findUnique({
      where: { playerId_currency: { playerId: f.playerId, currency: "GOLD" } },
    });
    assert.equal(account.balance, 0);
    assert.equal(await prisma.currencyLedgerEntry.count({ where: { playerId: f.playerId } }), 0);
    assert.equal(await prisma.idempotencyRecord.count({ where: { playerId: f.playerId, commandId } }), 0);
    const player = await prisma.playerCharacter.findUnique({ where: { id: f.playerId } });
    assert.equal(player.version, 1);
  } finally {
    await cleanup(f);
  }
});

test("PG-11 idempotency unique index tranzakción belül megakadályozza a dupla foglalást", async () => {
  const f = await createFixture();
  const commandId = randomUUID();
  try {
    await assert.rejects(prisma.$transaction(async (tx) => {
      const data = { playerId: f.playerId, commandId, commandType: "test.unique", payloadHash: "a".repeat(64) };
      await tx.idempotencyRecord.create({ data });
      await tx.idempotencyRecord.create({ data });
    }));
    assert.equal(await prisma.idempotencyRecord.count({ where: { playerId: f.playerId, commandId } }), 0);
  } finally {
    await cleanup(f);
  }
});

test("PG-12 CHECK constraint elutasít negatív pénzegyenleget és hibás equipment helyzetet", async () => {
  const f = await createFixture();
  try {
    await assert.rejects(prisma.$executeRaw`UPDATE "CurrencyAccount" SET "balance" = -1 WHERE "playerId" = ${f.playerId} AND "currency" = 'GOLD'::"CurrencyCode"`);
    await assert.rejects(prisma.itemInstance.create({
      data: {
        id: randomUUID(), playerId: f.playerId, itemId: "militiaBlade",
        location: "INVENTORY", equippedSlot: "weapon", updatedAt: new Date(),
      },
    }));
  } finally {
    await cleanup(f);
  }
});

test("PG-13 foreign és unknown player ID külsőleg azonos 404", async () => {
  const f = await createFixture();
  const foreign = await createFixture();
  try {
    const foreignError = await f.ownership.requireOwnedPlayer(f.playerId, foreign.ownerId).catch((error) => error);
    const unknownError = await f.ownership.requireOwnedPlayer(randomUUID(), f.ownerId).catch((error) => error);
    assert.equal(statusOf(foreignError), 404);
    assert.equal(statusOf(unknownError), 404);
    assert.deepEqual(foreignError.getResponse(), unknownError.getResponse());
  } finally {
    await cleanup(foreign);
    await cleanup(f);
  }
});

test("PG-14 debit/credit ledger delta összege megegyezik az egyenleggel", async () => {
  const f = await createFixture();
  try {
    await f.commands.execute({
      playerId: f.playerId, ownerId: f.ownerId, commandId: randomUUID(), commandType: "test.credit",
      expectedPlayerVersion: 1, payload: { amount: 100 },
      handler: async (tx, context, payload) => {
        const balance = await f.economy.credit(tx, {
          playerId: context.playerId, currency: "GOLD", amount: payload.amount,
          reasonCode: "PG14_CREDIT", commandId: context.commandId,
        });
        return success({ balance });
      },
    });
    await f.commands.execute({
      playerId: f.playerId, ownerId: f.ownerId, commandId: randomUUID(), commandType: "test.debit",
      expectedPlayerVersion: 2, payload: { amount: 30 },
      handler: async (tx, context, payload) => {
        const balance = await f.economy.debit(tx, {
          playerId: context.playerId, currency: "GOLD", amount: payload.amount,
          reasonCode: "PG14_DEBIT", commandId: context.commandId,
        });
        return success({ balance });
      },
    });
    const account = await prisma.currencyAccount.findUnique({
      where: { playerId_currency: { playerId: f.playerId, currency: "GOLD" } },
    });
    const entries = await prisma.currencyLedgerEntry.findMany({ where: { playerId: f.playerId, currency: "GOLD" } });
    assert.equal(account.balance, 70);
    assert.equal(entries.reduce((sum, entry) => sum + entry.delta, 0), 70);
    assert.deepEqual(new Set(entries.map((entry) => entry.balanceAfter)), new Set([100, 70]));
  } finally {
    await cleanup(f);
  }
});

test("PG-16 legacy import idempotens, stabil slothoz kapcsol és új snapshotot csak archivál", async () => {
  const f = await createFixture();
  try {
    await prisma.playerCharacter.delete({ where: { id: f.playerId } });
    const catalog = new ItemCatalogService();
    const importer = new LegacyImportService(prisma, catalog);
    const baseStats = Object.fromEntries(STAT_IDS.map((id) => [id, 5]));
    const snapshot = {
      initialized: true,
      saveVersion: 7,
      name: "Legacy Hero",
      avatarId: "vagabond",
      level: 1,
      xp: 0,
      health: 100,
      gold: 100,
      diamonds: 2,
      developmentPoints: 0,
      currentRegion: "outskirts",
      baseStats,
      inventory: [{ instanceId: "legacy-inventory-1", itemId: "oakShield" }],
      equipment: {
        weapon: { instanceId: "legacy-equipped-1", itemId: "militiaBlade" },
        shield: null,
        armor: null,
        accessory: null,
        boots: null,
      },
      shipments: { shipments: {} },
      questStatus: {},
      regionAccess: { outskirts: true },
      relationships: {},
      relationshipFacets: {},
      narrativeState: {},
      worldMemories: [],
      npcStates: {},
      journal: [],
      gmMessages: [],
      marketDemand: { preservedOnlyInSnapshot: true },
      temporaryStatBuffs: [{ id: "kept-in-snapshot", expiresAt: 123 }],
    };
    const input = {
      legacySlotKey: "local:aimorpg-final-demo-v1-29:primary",
      mappingSource: "documented-local-save-key",
      mappingNote: "The alpha.26 primary local save key is mapped to this stable character slot.",
      snapshot,
    };
    const first = await importer.importLegacy(f.ownerId, input);
    const second = await importer.importLegacy(f.ownerId, input);
    assert.equal(first.characterStateApplied, true);
    assert.equal(second.duplicate, true);
    assert.equal(second.characterId, first.characterId);
    assert.equal(await prisma.playerCharacter.count({ where: { ownerId: f.ownerId } }), 1);
    assert.equal(await prisma.itemInstance.count({ where: { playerId: first.characterId } }), 2);
    const gold = await prisma.currencyAccount.findUnique({
      where: { playerId_currency: { playerId: first.characterId, currency: "GOLD" } },
    });
    assert.equal(gold.balance, 100);
    assert.equal(await prisma.currencyLedgerEntry.count({ where: { playerId: first.characterId } }), 2);

    const laterSnapshot = { ...snapshot, xp: 10 };
    const later = await importer.importLegacy(f.ownerId, { ...input, snapshot: laterSnapshot });
    assert.equal(later.characterId, first.characterId);
    assert.equal(later.characterStateApplied, false);

    const { shipments: omittedV6ShipmentState, ...v6Base } = snapshot;
    const v6Snapshot = { ...v6Base, saveVersion: 6 };
    const v6 = await importer.importLegacy(f.ownerId, { ...input, snapshot: v6Snapshot });
    assert.equal(v6.characterId, first.characterId);
    assert.equal(v6.characterStateApplied, false);
    const v6Save = await prisma.gameSave.findUnique({ where: { id: v6.snapshotId } });
    assert.equal(v6Save.schemaVersion, 6);

    const currentPlayer = await prisma.playerCharacter.findUnique({ where: { id: first.characterId } });
    assert.equal(currentPlayer.xp, 0);
    assert.equal(await prisma.gameSave.count({ where: { ownerId: f.ownerId, characterId: first.characterId } }), 3);
    const aux = await prisma.playerAuxState.findUnique({ where: { playerId: first.characterId } });
    assert.equal("gold" in aux.payload, false);
    assert.equal("inventory" in aux.payload, false);
    assert.equal("marketDemand" in aux.payload, false);
    assert.equal("temporaryStatBuffs" in aux.payload, false);
  } finally {
    await cleanup(f);
  }
});

test("PostgreSQL integration test cleanup", async () => {
  await prisma.$queryRaw`SELECT 1`;
});

test.after(async () => {
  await prisma.$disconnect();
});
