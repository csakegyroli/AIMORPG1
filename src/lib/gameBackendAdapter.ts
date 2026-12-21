import { apiJson } from "./clientApi";

export type GameCommandEnvelope<TPayload> = {
  commandId: string;
  expectedPlayerVersion: number;
  payload: TPayload;
};

export type GameCommandResponse<TResult> = {
  commandId: string;
  replayed: boolean;
  playerVersion: number;
  serverTime: string;
  outcome: { status: "success" | "partial" | "failure"; code: string; message: string };
  data: TResult;
};

export type PlayerSummary = {
  id: string;
  name: string;
  avatarId: string;
  level: number;
  currentRegion: string;
  version: number;
  createdAt: string;
  updatedAt: string;
};

export type EquipmentSlot = "weapon" | "shield" | "armor" | "accessory" | "boots";

export type PlayerCharacterDto = PlayerSummary & {
  xp: number;
  health: number;
  developmentPoints: number;
  baseStats: Record<string, number>;
};

export type ItemInstanceDto = {
  id: string;
  itemId: string;
  location: "INVENTORY" | "EQUIPPED";
  equippedSlot?: EquipmentSlot | null;
  createdAt: string;
};

const playerPath = (playerId: string) => `/api/game/players/${encodeURIComponent(playerId)}`;

async function postCommand<TPayload, TResult>(
  path: string,
  command: GameCommandEnvelope<TPayload>,
) {
  return apiJson<GameCommandResponse<TResult>>(path, {
    method: "POST",
    body: JSON.stringify(command),
  });
}

/**
 * B.0.1 server adapter preparation only.
 * It is deliberately not wired into the live client store; authoritative frontend cutover
 * remains a separate owner decision. Callers must persist and reuse commandId across retries.
 */
export const gameBackendAdapter = {
  listPlayers: () => apiJson<{ players: PlayerSummary[] }>("/api/game/players"),

  getPlayer: (playerId: string) =>
    apiJson<{ player: PlayerCharacterDto }>(playerPath(playerId)),

  getInventory: (playerId: string) =>
    apiJson<{ items: ItemInstanceDto[] }>(`${playerPath(playerId)}/inventory`),

  getEquipment: (playerId: string) =>
    apiJson<{ equipment: Record<"weapon" | "shield" | "armor" | "accessory" | "boots", ItemInstanceDto | null> }>(
      `${playerPath(playerId)}/equipment`,
    ),

  getBalances: (playerId: string) =>
    apiJson<{ balances: { GOLD: number; DIAMOND: number } }>(
      `${playerPath(playerId)}/economy/balances`,
    ),

  getLedger: (playerId: string, limit = 50, cursor?: string) => {
    const query = new URLSearchParams({ limit: String(limit) });
    if (cursor) query.set("cursor", cursor);
    return apiJson<{ entries: Array<Record<string, unknown>>; nextCursor: string | null }>(
      `${playerPath(playerId)}/economy/ledger?${query.toString()}`,
    );
  },

  equip: (playerId: string, command: GameCommandEnvelope<{ itemInstanceId: string; slot: EquipmentSlot }>) =>
    postCommand<typeof command.payload, { equippedItemInstanceId: string; slot: EquipmentSlot }>(
      `${playerPath(playerId)}/commands/equipment/equip`, command,
    ),

  unequip: (playerId: string, command: GameCommandEnvelope<{ slot: EquipmentSlot }>) =>
    postCommand<typeof command.payload, { slot: EquipmentSlot; itemInstanceId: string | null; itemId: string | null }>(
      `${playerPath(playerId)}/commands/equipment/unequip`, command,
    ),

  consume: (playerId: string, command: GameCommandEnvelope<{ itemInstanceId: string }>) =>
    postCommand<typeof command.payload, { consumedItemInstanceId: string; health: number; restored: number }>(
      `${playerPath(playerId)}/commands/inventory/consume`, command,
    ),

  importLegacy: (input: {
    legacySlotKey: string;
    mappingSource: "cloud-save-slot" | "documented-local-save-key" | "owner-approved-mapping";
    mappingNote: string;
    label?: string;
    snapshot: Record<string, unknown>;
  }) => apiJson<{
    duplicate: boolean;
    characterStateApplied: boolean;
    characterId: string;
    snapshotId: string;
    playerVersion: number;
  }>("/api/game/players/import-legacy", {
    method: "POST",
    body: JSON.stringify(input),
  }),
};
