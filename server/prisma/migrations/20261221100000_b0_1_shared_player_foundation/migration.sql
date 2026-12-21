-- B.0.1 shared player foundation. Additive only; existing foundation tables remain untouched.
CREATE TYPE "ItemLocation" AS ENUM ('INVENTORY', 'EQUIPPED');
CREATE TYPE "EquipmentSlot" AS ENUM ('weapon', 'shield', 'armor', 'accessory', 'boots');
CREATE TYPE "CurrencyCode" AS ENUM ('GOLD', 'DIAMOND');

CREATE TABLE "PlayerCharacter" (
  "id" TEXT NOT NULL,
  "ownerId" TEXT NOT NULL,
  "name" VARCHAR(40) NOT NULL,
  "avatarId" VARCHAR(32) NOT NULL DEFAULT 'vagabond',
  "level" INTEGER NOT NULL DEFAULT 1,
  "xp" INTEGER NOT NULL DEFAULT 0,
  "health" INTEGER NOT NULL DEFAULT 100,
  "developmentPoints" INTEGER NOT NULL DEFAULT 0,
  "currentRegion" VARCHAR(32) NOT NULL DEFAULT 'outskirts',
  "baseStats" JSONB NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "legacySlotKey" VARCHAR(160),
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PlayerCharacter_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "PlayerCharacter_level_check" CHECK ("level" >= 1),
  CONSTRAINT "PlayerCharacter_xp_check" CHECK ("xp" >= 0),
  CONSTRAINT "PlayerCharacter_health_check" CHECK ("health" >= 0),
  CONSTRAINT "PlayerCharacter_developmentPoints_check" CHECK ("developmentPoints" >= 0),
  CONSTRAINT "PlayerCharacter_version_check" CHECK ("version" >= 1)
);
CREATE UNIQUE INDEX "PlayerCharacter_id_ownerId_key" ON "PlayerCharacter"("id", "ownerId");
CREATE UNIQUE INDEX "PlayerCharacter_ownerId_legacySlotKey_key" ON "PlayerCharacter"("ownerId", "legacySlotKey");
CREATE INDEX "PlayerCharacter_ownerId_updatedAt_idx" ON "PlayerCharacter"("ownerId", "updatedAt");
ALTER TABLE "PlayerCharacter" ADD CONSTRAINT "PlayerCharacter_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "PlayerAuxState" (
  "playerId" TEXT NOT NULL,
  "schemaVersion" INTEGER NOT NULL DEFAULT 1,
  "payload" JSONB NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "PlayerAuxState_pkey" PRIMARY KEY ("playerId"),
  CONSTRAINT "PlayerAuxState_schemaVersion_check" CHECK ("schemaVersion" >= 1)
);
ALTER TABLE "PlayerAuxState" ADD CONSTRAINT "PlayerAuxState_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "PlayerCharacter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "ItemInstance" (
  "id" TEXT NOT NULL,
  "playerId" TEXT NOT NULL,
  "itemId" VARCHAR(100) NOT NULL,
  "location" "ItemLocation" NOT NULL DEFAULT 'INVENTORY',
  "equippedSlot" "EquipmentSlot",
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ItemInstance_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ItemInstance_location_slot_check" CHECK (("location" = 'EQUIPPED' AND "equippedSlot" IS NOT NULL) OR ("location" = 'INVENTORY' AND "equippedSlot" IS NULL))
);
CREATE UNIQUE INDEX "ItemInstance_playerId_id_key" ON "ItemInstance"("playerId", "id");
CREATE UNIQUE INDEX "ItemInstance_playerId_equippedSlot_key" ON "ItemInstance"("playerId", "equippedSlot");
CREATE INDEX "ItemInstance_playerId_location_idx" ON "ItemInstance"("playerId", "location");
CREATE INDEX "ItemInstance_playerId_itemId_idx" ON "ItemInstance"("playerId", "itemId");
ALTER TABLE "ItemInstance" ADD CONSTRAINT "ItemInstance_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "PlayerCharacter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "CurrencyAccount" (
  "id" TEXT NOT NULL,
  "playerId" TEXT NOT NULL,
  "currency" "CurrencyCode" NOT NULL,
  "balance" INTEGER NOT NULL DEFAULT 0,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "CurrencyAccount_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CurrencyAccount_balance_check" CHECK ("balance" >= 0),
  CONSTRAINT "CurrencyAccount_version_check" CHECK ("version" >= 1)
);
CREATE UNIQUE INDEX "CurrencyAccount_playerId_currency_key" ON "CurrencyAccount"("playerId", "currency");
ALTER TABLE "CurrencyAccount" ADD CONSTRAINT "CurrencyAccount_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "PlayerCharacter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "CurrencyLedgerEntry" (
  "id" TEXT NOT NULL,
  "playerId" TEXT NOT NULL,
  "currency" "CurrencyCode" NOT NULL,
  "delta" INTEGER NOT NULL,
  "balanceAfter" INTEGER NOT NULL,
  "reasonCode" VARCHAR(64) NOT NULL,
  "referenceType" VARCHAR(64),
  "referenceId" VARCHAR(100),
  "commandId" VARCHAR(100) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CurrencyLedgerEntry_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "CurrencyLedgerEntry_delta_check" CHECK ("delta" <> 0),
  CONSTRAINT "CurrencyLedgerEntry_balanceAfter_check" CHECK ("balanceAfter" >= 0)
);
CREATE UNIQUE INDEX "CurrencyLedgerEntry_playerId_commandId_currency_key" ON "CurrencyLedgerEntry"("playerId", "commandId", "currency");
CREATE INDEX "CurrencyLedgerEntry_playerId_createdAt_idx" ON "CurrencyLedgerEntry"("playerId", "createdAt");
ALTER TABLE "CurrencyLedgerEntry" ADD CONSTRAINT "CurrencyLedgerEntry_playerId_currency_fkey" FOREIGN KEY ("playerId", "currency") REFERENCES "CurrencyAccount"("playerId", "currency") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "IdempotencyRecord" (
  "id" TEXT NOT NULL,
  "playerId" TEXT NOT NULL,
  "commandId" VARCHAR(100) NOT NULL,
  "commandType" VARCHAR(100) NOT NULL,
  "payloadHash" CHAR(64) NOT NULL,
  "resultJson" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "IdempotencyRecord_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "IdempotencyRecord_playerId_commandId_key" ON "IdempotencyRecord"("playerId", "commandId");
CREATE INDEX "IdempotencyRecord_playerId_createdAt_idx" ON "IdempotencyRecord"("playerId", "createdAt");
ALTER TABLE "IdempotencyRecord" ADD CONSTRAINT "IdempotencyRecord_playerId_fkey" FOREIGN KEY ("playerId") REFERENCES "PlayerCharacter"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Composite FK enforces that a linked legacy snapshot and its character share the same owner.
ALTER TABLE "GameSave" ADD COLUMN "characterId" TEXT;
ALTER TABLE "GameSave" ADD CONSTRAINT "GameSave_characterId_ownerId_fkey" FOREIGN KEY ("characterId", "ownerId") REFERENCES "PlayerCharacter"("id", "ownerId") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE INDEX "GameSave_ownerId_characterId_updatedAt_idx" ON "GameSave"("ownerId", "characterId", "updatedAt");
