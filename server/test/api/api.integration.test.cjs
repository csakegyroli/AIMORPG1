require("reflect-metadata");
const test = require("node:test");
const assert = require("node:assert/strict");
const { randomUUID } = require("node:crypto");
const { NestFactory } = require("@nestjs/core");
const { ValidationPipe } = require("@nestjs/common");
const cookieParser = require("cookie-parser");
const { PrismaClient } = require("@prisma/client");
const { AppModule } = require("../../dist/app.module");
const { STAT_IDS } = require("../../dist/catalog/item-catalog.generated");

process.env.NODE_ENV = "test";
process.env.WEB_ORIGIN = "http://localhost:3000";

test("API integration: session ownership, inventory/equipment commands and legacy GameSave compatibility", async () => {
  const app = await NestFactory.create(AppModule, { logger: ["error", "warn"], abortOnError: false });
  app.setGlobalPrefix("api");
  app.use(cookieParser());
  app.useGlobalPipes(new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    transformOptions: { enableImplicitConversion: false },
  }));
  await app.listen(0, "127.0.0.1");

  const address = app.getHttpServer().address();
  const baseUrl = `http://127.0.0.1:${address.port}/api`;
  const db = new PrismaClient();
  let registeredEmail;
  let foreignUserId;
  try {
    const email = `api-${randomUUID()}@example.test`;
    registeredEmail = email;
    const register = await fetch(`${baseUrl}/auth/register`, {
      method: "POST",
      headers: { "content-type": "application/json", origin: "http://localhost:3000" },
      body: JSON.stringify({ email, password: "AIMORPG-Test-Password-123!", displayName: "API Tester" }),
    });
    assert.equal(register.status, 201);
    const setCookie = register.headers.get("set-cookie");
    assert.ok(setCookie);
    const cookie = setCookie.split(";")[0];

    const user = await db.user.findUnique({ where: { email } });
    assert.ok(user);
    const player = await db.playerCharacter.create({
      data: {
        ownerId: user.id,
        name: "API Hero",
        baseStats: Object.fromEntries(STAT_IDS.map((id) => [id, 5])),
        health: 50,
      },
    });
    const now = new Date();
    const weaponId = randomUUID();
    const foodId = randomUUID();
    await db.itemInstance.createMany({
      data: [
        { id: weaponId, playerId: player.id, itemId: "militiaBlade", location: "INVENTORY", createdAt: now, updatedAt: now },
        { id: foodId, playerId: player.id, itemId: "heartyStew", location: "INVENTORY", createdAt: now, updatedAt: now },
      ],
    });
    await db.currencyAccount.createMany({
      data: [
        { playerId: player.id, currency: "GOLD", balance: 0, version: 1, createdAt: now, updatedAt: now },
        { playerId: player.id, currency: "DIAMOND", balance: 0, version: 1, createdAt: now, updatedAt: now },
      ],
    });

    const authHeaders = { cookie, origin: "http://localhost:3000" };
    const listResponse = await fetch(`${baseUrl}/game/players`, { headers: authHeaders });
    assert.equal(listResponse.status, 200);
    const list = await listResponse.json();
    assert.equal(list.players.length, 1);
    assert.equal(list.players[0].id, player.id);

    const playerResponse = await fetch(`${baseUrl}/game/players/${player.id}`, { headers: authHeaders });
    assert.equal(playerResponse.status, 200);
    assert.equal((await playerResponse.json()).player.version, 1);

    const inventoryResponse = await fetch(`${baseUrl}/game/players/${player.id}/inventory`, { headers: authHeaders });
    assert.equal(inventoryResponse.status, 200);
    assert.equal((await inventoryResponse.json()).items.length, 2);

    const equipResponse = await fetch(`${baseUrl}/game/players/${player.id}/commands/equipment/equip`, {
      method: "POST",
      headers: { ...authHeaders, "content-type": "application/json" },
      body: JSON.stringify({
        commandId: randomUUID(),
        expectedPlayerVersion: 1,
        payload: { itemInstanceId: weaponId, slot: "weapon" },
      }),
    });
    assert.equal(equipResponse.status, 200);
    const equipped = await equipResponse.json();
    assert.equal(equipped.playerVersion, 2);
    assert.equal(equipped.outcome.code, "ITEM_EQUIPPED");

    const equipmentResponse = await fetch(`${baseUrl}/game/players/${player.id}/equipment`, { headers: authHeaders });
    assert.equal(equipmentResponse.status, 200);
    const equipment = await equipmentResponse.json();
    assert.equal(equipment.equipment.weapon.id, weaponId);

    const consumeResponse = await fetch(`${baseUrl}/game/players/${player.id}/commands/inventory/consume`, {
      method: "POST",
      headers: { ...authHeaders, "content-type": "application/json" },
      body: JSON.stringify({
        commandId: randomUUID(),
        expectedPlayerVersion: 2,
        payload: { itemInstanceId: foodId },
      }),
    });
    assert.equal(consumeResponse.status, 200);
    const consumed = await consumeResponse.json();
    assert.equal(consumed.playerVersion, 3);
    assert.equal(consumed.data.health, 75);

    const balancesResponse = await fetch(`${baseUrl}/game/players/${player.id}/economy/balances`, { headers: authHeaders });
    assert.equal(balancesResponse.status, 200);
    const balances = await balancesResponse.json();
    assert.equal(balances.balances.GOLD, 0);
    assert.equal(balances.balances.DIAMOND, 0);

    const legacySaveResponse = await fetch(`${baseUrl}/game/saves`, {
      method: "POST",
      headers: { ...authHeaders, "content-type": "application/json" },
      body: JSON.stringify({
        label: "Compatibility snapshot",
        schemaVersion: 7,
        payload: {
          initialized: true,
          saveVersion: 7,
          name: "API Hero",
          equipment: {},
          inventory: [],
          baseStats: {},
        },
      }),
    });
    assert.equal(legacySaveResponse.status, 201);
    const legacySave = await legacySaveResponse.json();
    const savesResponse = await fetch(`${baseUrl}/game/saves`, { headers: authHeaders });
    assert.equal(savesResponse.status, 200);
    assert.equal((await savesResponse.json()).saves.some((save) => save.id === legacySave.save.id), true);

    const foreign = await db.user.create({
      data: {
        email: `foreign-${randomUUID()}@example.test`,
        passwordHash: "integration-test-only",
        displayName: "Foreign User",
      },
    });
    foreignUserId = foreign.id;
    const foreignPlayer = await db.playerCharacter.create({
      data: { ownerId: foreign.id, name: "Foreign Hero", baseStats: Object.fromEntries(STAT_IDS.map((id) => [id, 5])) },
    });
    const foreignResponse = await fetch(`${baseUrl}/game/players/${foreignPlayer.id}`, { headers: authHeaders });
    assert.equal(foreignResponse.status, 404);

    const unauthenticated = await fetch(`${baseUrl}/game/players`);
    assert.equal(unauthenticated.status, 401);
  } finally {
    await app.close();
    if (foreignUserId) await db.user.delete({ where: { id: foreignUserId } }).catch(() => undefined);
    if (registeredEmail) await db.user.deleteMany({ where: { email: registeredEmail } }).catch(() => undefined);
    await db.$disconnect();
  }
});
