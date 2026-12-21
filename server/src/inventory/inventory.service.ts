import { Injectable, UnprocessableEntityException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { CommandExecutorService } from "../common/commands/command-executor.service";
import { ItemCatalogService } from "../catalog/item-catalog.service";
import { PlayerOwnershipService } from "../players/player-ownership.service";
import { PrismaService } from "../prisma.service";

@Injectable()
export class InventoryService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ownership: PlayerOwnershipService,
    private readonly commands: CommandExecutorService,
    private readonly catalog: ItemCatalogService,
  ) {}

  async getInventory(playerId: string, ownerId: string) {
    await this.ownership.requireOwnedPlayer(playerId, ownerId);
    const items = await this.prisma.itemInstance.findMany({
      where: { playerId, location: "INVENTORY" },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { id: true, itemId: true, location: true, createdAt: true },
    });
    return { items };
  }

  consume(input: {
    playerId: string;
    ownerId: string;
    commandId: string;
    expectedPlayerVersion: number;
    itemInstanceId: string;
  }) {
    return this.commands.execute({
      playerId: input.playerId,
      ownerId: input.ownerId,
      commandId: input.commandId,
      commandType: "inventory.consume",
      expectedPlayerVersion: input.expectedPlayerVersion,
      payload: { itemInstanceId: input.itemInstanceId },
      handler: async (tx, context, payload) => {
        const instance = await tx.itemInstance.findFirst({
          where: {
            id: payload.itemInstanceId,
            playerId: context.playerId,
            location: "INVENTORY",
          },
          select: { id: true, itemId: true },
        });
        if (!instance) {
          throw new UnprocessableEntityException({ code: "ITEM_NOT_IN_INVENTORY" });
        }

        const definition = this.catalog.get(instance.itemId);
        if (!definition || this.catalog.isProtected(definition)) {
          throw new UnprocessableEntityException({ code: "ITEM_NOT_USABLE" });
        }
        if (definition.type !== "consumable") {
          throw new UnprocessableEntityException({ code: "ITEM_NOT_CONSUMABLE" });
        }

        const effects = definition.effects ?? {};
        if (effects.tempItemStat) {
          throw new UnprocessableEntityException({ code: "ITEM_REQUIRES_EQUIPPED_TARGET" });
        }
        if (effects.tempStrength || effects.statBoost) {
          throw new UnprocessableEntityException({ code: "ITEM_EFFECT_REQUIRES_APPROVED_BUFF_DOMAIN" });
        }

        const player = await tx.playerCharacter.findFirst({
          where: { id: context.playerId, ownerId: context.ownerId },
          select: { health: true, baseStats: true },
        });
        if (!player) {
          throw new UnprocessableEntityException({ code: "PLAYER_STATE_UNAVAILABLE" });
        }

        const stats = player.baseStats && typeof player.baseStats === "object" && !Array.isArray(player.baseStats)
          ? player.baseStats as Record<string, Prisma.JsonValue>
          : {};
        const enduranceValue = stats.endurance;
        const endurance = typeof enduranceValue === "number" && Number.isFinite(enduranceValue)
          ? Math.max(0, Math.trunc(enduranceValue))
          : 0;
        const maxHealth = 100 + endurance * 5;
        const heal = Math.ceil(maxHealth * (effects.healPercent ?? 0) / 100) + (effects.heal ?? 0);
        if (!Number.isFinite(heal) || heal <= 0) {
          throw new UnprocessableEntityException({ code: "ITEM_HAS_NO_SUPPORTED_CONSUME_EFFECT" });
        }
        if (player.health >= maxHealth) {
          throw new UnprocessableEntityException({ code: "HEALTH_ALREADY_FULL" });
        }

        const restored = Math.min(maxHealth - player.health, heal);
        const health = player.health + restored;
        await tx.playerCharacter.update({
          where: { id: context.playerId },
          data: { health },
        });
        await tx.itemInstance.delete({ where: { id: instance.id } });

        return {
          outcome: { status: "success" as const, code: "ITEM_CONSUMED", message: `${definition.name}: +${restored} életerő.` },
          data: { consumedItemInstanceId: instance.id, itemId: instance.itemId, health, maxHealth, restored },
        };
      },
    });
  }
}
