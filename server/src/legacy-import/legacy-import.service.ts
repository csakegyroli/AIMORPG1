import { createHash } from "node:crypto";
import { BadRequestException, Injectable, UnprocessableEntityException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { ItemCatalogService, type AuthoredEquipmentSlot } from "../catalog/item-catalog.service";
import { STAT_IDS } from "../catalog/item-catalog.generated";
import { PrismaService } from "../prisma.service";
import { migrateShipmentState } from "./shipment-migration.generated";
import type { LegacyImportDto } from "./dto/legacy-import.dto";

const REGIONS = ["outskirts", "market", "arena", "harbor", "inner", "palace", "forest"] as const;
const EQUIPMENT_SLOTS: AuthoredEquipmentSlot[] = ["weapon", "shield", "armor", "accessory", "boots"];
const AUX_STATE_ALLOWLIST = [
  "questStatus",
  "regionAccess",
  "relationships",
  "relationshipFacets",
  "narrativeState",
  "worldMemories",
  "npcStates",
  "journal",
  "gmMessages",
  "mainQuestFollowing",
  "followedChapter",
  "trackedQuestId",
  "trackedSideQuestId",
] as const;
const MAX_SAVE_BYTES = 900 * 1024;
const MAX_INT = 2_147_483_647;

type JsonRecord = Record<string, unknown>;
type ImportedItem = {
  id: string;
  itemId: string;
  location: "INVENTORY" | "EQUIPPED";
  equippedSlot: AuthoredEquipmentSlot | null;
};

type ValidatedSnapshot = {
  name: string;
  avatarId: "vagabond" | "ranger";
  level: number;
  xp: number;
  health: number;
  developmentPoints: number;
  currentRegion: (typeof REGIONS)[number];
  baseStats: Record<string, number>;
  gold: number;
  diamonds: number;
  items: ImportedItem[];
  auxPayload: JsonRecord;
  shipmentCount: number;
  fingerprint: string;
};

function isRecord(value: unknown): value is JsonRecord {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function isIntegerInRange(value: unknown, min: number, max: number): value is number {
  return typeof value === "number" && Number.isSafeInteger(value) && value >= min && value <= max;
}

function invalid(field: string, reason: string): never {
  throw new BadRequestException({
    code: "LEGACY_IMPORT_INVALID",
    issues: [{ field, reason }],
  });
}

@Injectable()
export class LegacyImportService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly catalog: ItemCatalogService,
  ) {}

  async importLegacy(ownerId: string, input: LegacyImportDto) {
    const legacySlotKey = input.legacySlotKey.trim();
    if (!legacySlotKey) throw new UnprocessableEntityException({ code: "LEGACY_SLOT_MAPPING_REQUIRED" });
    const snapshot = this.validateSnapshot(input.snapshot);
    const label = (input.label?.trim() || `Legacy: ${snapshot.name}`).slice(0, 70);

    for (let attempt = 1; attempt <= 3; attempt += 1) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          const existingPlayer = await tx.playerCharacter.findUnique({
            where: { ownerId_legacySlotKey: { ownerId, legacySlotKey } },
            select: { id: true, version: true },
          });

          if (existingPlayer) {
            const duplicate = await tx.gameSave.findFirst({
              where: {
                ownerId,
                characterId: existingPlayer.id,
                snapshotFingerprint: snapshot.fingerprint,
              },
              select: { id: true },
            });
            if (duplicate) {
              return {
                duplicate: true,
                characterStateApplied: false,
                characterId: existingPlayer.id,
                snapshotId: duplicate.id,
                playerVersion: existingPlayer.version,
              };
            }

            const saveCount = await tx.gameSave.count({ where: { ownerId } });
            if (saveCount >= 10) {
              throw new UnprocessableEntityException({ code: "LEGACY_SAVE_LIMIT_REACHED" });
            }
            const saved = await tx.gameSave.create({
              data: {
                ownerId,
                characterId: existingPlayer.id,
                snapshotFingerprint: snapshot.fingerprint,
                label,
                schemaVersion: 7,
                payload: input.snapshot as Prisma.InputJsonValue,
              },
              select: { id: true },
            });
            await tx.securityEvent.create({
              data: {
                userId: ownerId,
                eventType: "legacy.snapshot_archived",
                detail: {
                  characterId: existingPlayer.id,
                  legacySlotKey,
                  snapshotFingerprint: snapshot.fingerprint,
                  mappingSource: input.mappingSource,
                  mappingNote: input.mappingNote,
                  characterStateApplied: false,
                },
              },
            });
            return {
              duplicate: false,
              characterStateApplied: false,
              characterId: existingPlayer.id,
              snapshotId: saved.id,
              playerVersion: existingPlayer.version,
            };
          }

          const saveCount = await tx.gameSave.count({ where: { ownerId } });
          if (saveCount >= 10) {
            throw new UnprocessableEntityException({ code: "LEGACY_SAVE_LIMIT_REACHED" });
          }

          const player = await tx.playerCharacter.create({
            data: {
              ownerId,
              name: snapshot.name,
              avatarId: snapshot.avatarId,
              level: snapshot.level,
              xp: snapshot.xp,
              health: snapshot.health,
              developmentPoints: snapshot.developmentPoints,
              currentRegion: snapshot.currentRegion,
              baseStats: snapshot.baseStats as Prisma.InputJsonValue,
              legacySlotKey,
            },
            select: { id: true, version: true },
          });

          if (snapshot.auxPayload && Object.keys(snapshot.auxPayload).length > 1) {
            await tx.playerAuxState.create({
              data: {
                playerId: player.id,
                schemaVersion: 1,
                payload: snapshot.auxPayload as Prisma.InputJsonValue,
              },
            });
          }

          if (snapshot.items.length > 0) {
            const now = new Date();
            await tx.itemInstance.createMany({
              data: snapshot.items.map((item) => ({
                id: item.id,
                playerId: player.id,
                itemId: item.itemId,
                location: item.location,
                equippedSlot: item.equippedSlot,
                createdAt: now,
                updatedAt: now,
              })),
            });
          }

          const now = new Date();
          await tx.currencyAccount.createMany({
            data: [
              { playerId: player.id, currency: "GOLD", balance: snapshot.gold, version: 1, createdAt: now, updatedAt: now },
              { playerId: player.id, currency: "DIAMOND", balance: snapshot.diamonds, version: 1, createdAt: now, updatedAt: now },
            ],
          });

          const openingEntries = [
            { currency: "GOLD" as const, amount: snapshot.gold },
            { currency: "DIAMOND" as const, amount: snapshot.diamonds },
          ].filter((entry) => entry.amount > 0);
          if (openingEntries.length > 0) {
            await tx.currencyLedgerEntry.createMany({
              data: openingEntries.map((entry) => ({
                playerId: player.id,
                currency: entry.currency,
                delta: entry.amount,
                balanceAfter: entry.amount,
                reasonCode: "LEGACY_IMPORT_OPENING_BALANCE",
                referenceType: "legacy_snapshot",
                referenceId: snapshot.fingerprint,
                commandId: `legacy-import:${snapshot.fingerprint}`,
              })),
            });
          }

          const saved = await tx.gameSave.create({
            data: {
              ownerId,
              characterId: player.id,
              snapshotFingerprint: snapshot.fingerprint,
              label,
              schemaVersion: 7,
              payload: input.snapshot as Prisma.InputJsonValue,
            },
            select: { id: true },
          });

          await tx.securityEvent.create({
            data: {
              userId: ownerId,
              eventType: "legacy.character_imported",
              detail: {
                characterId: player.id,
                legacySlotKey,
                snapshotFingerprint: snapshot.fingerprint,
                mappingSource: input.mappingSource,
                mappingNote: input.mappingNote,
                itemInstanceCount: snapshot.items.length,
                shipmentCount: snapshot.shipmentCount,
                characterStateApplied: true,
              },
            },
          });

          return {
            duplicate: false,
            characterStateApplied: true,
            characterId: player.id,
            snapshotId: saved.id,
            playerVersion: player.version,
          };
        }, {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          maxWait: 10_000,
          timeout: 30_000,
        });
      } catch (error) {
        if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
          const player = await this.prisma.playerCharacter.findUnique({
            where: { ownerId_legacySlotKey: { ownerId, legacySlotKey } },
            select: { id: true, version: true },
          });
          if (player) {
            const duplicate = await this.prisma.gameSave.findFirst({
              where: { ownerId, characterId: player.id, snapshotFingerprint: snapshot.fingerprint },
              select: { id: true },
            });
            if (duplicate) {
              return {
                duplicate: true,
                characterStateApplied: false,
                characterId: player.id,
                snapshotId: duplicate.id,
                playerVersion: player.version,
              };
            }
            if (attempt < 3) continue;
          }
        }
        throw error;
      }
    }

    throw new UnprocessableEntityException({ code: "LEGACY_IMPORT_RETRY_EXHAUSTED" });
  }

  private validateSnapshot(raw: unknown): ValidatedSnapshot {
    if (!isRecord(raw)) invalid("snapshot", "JSON objektum szükséges.");
    const bytes = Buffer.byteLength(JSON.stringify(raw), "utf8");
    if (bytes > MAX_SAVE_BYTES) invalid("snapshot", "A mentés meghaladja a 900 KB-os korlátot.");
    if (raw.initialized !== true) invalid("initialized", "Csak inicializált mentés importálható.");
    if (raw.saveVersion !== 7) invalid("saveVersion", "Csak a támogatott 7-es mentésverzió importálható.");

    if (typeof raw.name !== "string" || raw.name.trim().length < 1 || raw.name.trim().length > 40) invalid("name", "A karakter neve 1–40 karakter legyen.");
    if (raw.avatarId !== "vagabond" && raw.avatarId !== "ranger") invalid("avatarId", "Ismeretlen avatar azonosító.");
    if (!isIntegerInRange(raw.level, 1, 1000)) invalid("level", "A szint 1 és 1000 közötti egész szám legyen.");
    if (!isIntegerInRange(raw.xp, 0, MAX_INT)) invalid("xp", "Az XP nemnegatív egész szám legyen.");
    if (!isIntegerInRange(raw.developmentPoints, 0, MAX_INT)) invalid("developmentPoints", "A fejlesztési pont nemnegatív egész szám legyen.");
    if (typeof raw.currentRegion !== "string" || !(REGIONS as readonly string[]).includes(raw.currentRegion)) invalid("currentRegion", "Ismeretlen régió.");

    if (!isRecord(raw.baseStats)) invalid("baseStats", "A statmező objektum legyen.");
    const statKeys = Object.keys(raw.baseStats);
    if (statKeys.length !== STAT_IDS.length || STAT_IDS.some((id) => !Object.prototype.hasOwnProperty.call(raw.baseStats, id))) {
      invalid("baseStats", "A statkészlet nem egyezik az authored statdefiníciókkal.");
    }
    const baseStats: Record<string, number> = {};
    for (const id of STAT_IDS) {
      const value = raw.baseStats[id];
      if (!isIntegerInRange(value, 0, 10_000)) invalid(`baseStats.${id}`, "A statérték 0–10000 közötti egész szám legyen.");
      baseStats[id] = value;
    }
    const maxHealth = 100 + Math.max(0, baseStats.endurance ?? 0) * 5;
    if (!isIntegerInRange(raw.health, 0, maxHealth)) invalid("health", `Az életerő 0 és ${maxHealth} közötti egész szám legyen.`);

    if (!isIntegerInRange(raw.gold, 0, MAX_INT)) invalid("gold", "Az arany nemnegatív 32 bites egész szám legyen.");
    if (!isIntegerInRange(raw.diamonds, 0, MAX_INT)) invalid("diamonds", "A gyémánt nemnegatív 32 bites egész szám legyen.");

    if (!Array.isArray(raw.inventory)) invalid("inventory", "A leltár tömb legyen.");
    if (!isRecord(raw.equipment)) invalid("equipment", "A felszerelés objektum legyen.");

    const items: ImportedItem[] = [];
    const instanceIds = new Set<string>();
    const addItem = (value: unknown, location: "INVENTORY" | "EQUIPPED", equippedSlot: AuthoredEquipmentSlot | null, field: string) => {
      if (!isRecord(value)) invalid(field, "Tárgypéldány objektum szükséges.");
      if (typeof value.instanceId !== "string" || value.instanceId.length < 1 || value.instanceId.length > 100) invalid(`${field}.instanceId`, "Érvényes instanceId szükséges.");
      if (typeof value.itemId !== "string" || value.itemId.length < 1 || value.itemId.length > 100) invalid(`${field}.itemId`, "Érvényes itemId szükséges.");
      if (instanceIds.has(value.instanceId)) invalid(`${field}.instanceId`, "Az instanceId az inventory és equipment között is egyedi kell legyen.");
      if (!this.catalog.get(value.itemId)) invalid(`${field}.itemId`, "Az itemId nem szerepel az authored ITEMS katalógusban.");
      if (location === "EQUIPPED") {
        const definition = this.catalog.get(value.itemId);
        if (!definition || this.catalog.equipmentSlot(definition) !== equippedSlot) invalid(field, "A felszerelési slot nem egyezik az authored item definícióval.");
      }
      instanceIds.add(value.instanceId);
      items.push({ id: value.instanceId, itemId: value.itemId, location, equippedSlot });
    };

    for (let index = 0; index < raw.inventory.length; index += 1) {
      addItem(raw.inventory[index], "INVENTORY", null, `inventory[${index}]`);
    }
    for (const slot of EQUIPMENT_SLOTS) {
      if (!Object.prototype.hasOwnProperty.call(raw.equipment, slot)) invalid(`equipment.${slot}`, "A felszerelési slot hiányzik.");
      const value = raw.equipment[slot];
      if (value !== null) addItem(value, "EQUIPPED", slot, `equipment.${slot}`);
    }

    const auxPayload: JsonRecord = { manifestVersion: 1 };
    for (const field of AUX_STATE_ALLOWLIST) {
      if (Object.prototype.hasOwnProperty.call(raw, field)) auxPayload[field] = raw[field];
    }

    // Reuse the exact alpha.26 Damar migration/normalization code; do not rewrite Shipment rules here.
    const normalizedShipments = migrateShipmentState(raw.saveVersion, raw.shipments, Array.from(this.catalogIds()));
    const shipmentCount = Object.keys(normalizedShipments.shipments).length;

    const canonicalSnapshot = JSON.stringify(raw, Object.keys(raw).sort());
    const fingerprint = createHash("sha256").update(canonicalSnapshot, "utf8").digest("hex");

    return {
      name: raw.name.trim(),
      avatarId: raw.avatarId,
      level: raw.level,
      xp: raw.xp,
      health: raw.health,
      developmentPoints: raw.developmentPoints,
      currentRegion: raw.currentRegion as (typeof REGIONS)[number],
      baseStats,
      gold: raw.gold,
      diamonds: raw.diamonds,
      items,
      auxPayload,
      shipmentCount,
      fingerprint,
    };
  }

  private *catalogIds() {
    // The catalog service is the single source; item IDs are collected from validated snapshot entries.
    // Shipment normalization needs the complete canonical ID set, not just imported inventory.
    for (const id of this.catalog["byId"].keys()) yield id;
  }
}
