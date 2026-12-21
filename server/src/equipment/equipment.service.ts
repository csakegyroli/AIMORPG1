import { Injectable, UnprocessableEntityException } from "@nestjs/common";
import { CommandExecutorService } from "../common/commands/command-executor.service";
import { ItemCatalogService, type AuthoredEquipmentSlot } from "../catalog/item-catalog.service";
import { PlayerOwnershipService } from "../players/player-ownership.service";
import { PrismaService } from "../prisma.service";

const EQUIPMENT_SLOTS: AuthoredEquipmentSlot[] = ["weapon", "shield", "armor", "accessory", "boots"];

@Injectable()
export class EquipmentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ownership: PlayerOwnershipService,
    private readonly commands: CommandExecutorService,
    private readonly catalog: ItemCatalogService,
  ) {}

  async getEquipment(playerId: string, ownerId: string) {
    await this.ownership.requireOwnedPlayer(playerId, ownerId);
    const instances = await this.prisma.itemInstance.findMany({
      where: { playerId, location: "EQUIPPED" },
      orderBy: { equippedSlot: "asc" },
      select: { id: true, itemId: true, location: true, equippedSlot: true, createdAt: true },
    });
    const equipment = Object.fromEntries(EQUIPMENT_SLOTS.map((slot) => [
      slot,
      instances.find((instance) => instance.equippedSlot === slot) ?? null,
    ])) as Record<AuthoredEquipmentSlot, (typeof instances)[number] | null>;
    return { equipment };
  }

  equip(input: {
    playerId: string;
    ownerId: string;
    commandId: string;
    expectedPlayerVersion: number;
    itemInstanceId: string;
    slot: AuthoredEquipmentSlot;
  }) {
    return this.commands.execute({
      playerId: input.playerId,
      ownerId: input.ownerId,
      commandId: input.commandId,
      commandType: "equipment.equip",
      expectedPlayerVersion: input.expectedPlayerVersion,
      payload: { itemInstanceId: input.itemInstanceId, slot: input.slot },
      handler: async (tx, context, payload) => {
        const target = await tx.itemInstance.findFirst({
          where: {
            id: payload.itemInstanceId,
            playerId: context.playerId,
            location: "INVENTORY",
          },
          select: { id: true, itemId: true },
        });
        if (!target) {
          throw new UnprocessableEntityException({ code: "ITEM_NOT_IN_INVENTORY" });
        }

        const definition = this.catalog.get(target.itemId);
        if (!definition || this.catalog.isProtected(definition)) {
          throw new UnprocessableEntityException({ code: "ITEM_NOT_EQUIPPABLE" });
        }
        if (this.catalog.equipmentSlot(definition) !== payload.slot) {
          throw new UnprocessableEntityException({ code: "EQUIPMENT_SLOT_MISMATCH" });
        }

        const displaced = await tx.itemInstance.findFirst({
          where: {
            playerId: context.playerId,
            location: "EQUIPPED",
            equippedSlot: payload.slot,
          },
          select: { id: true, itemId: true },
        });
        if (displaced) {
          await tx.itemInstance.update({
            where: { id: displaced.id },
            data: { location: "INVENTORY", equippedSlot: null },
          });
        }

        await tx.itemInstance.update({
          where: { id: target.id },
          data: { location: "EQUIPPED", equippedSlot: payload.slot },
        });

        return {
          outcome: { status: "success" as const, code: "ITEM_EQUIPPED", message: `${definition.name} felszerelve.` },
          data: {
            equippedItemInstanceId: target.id,
            itemId: target.itemId,
            slot: payload.slot,
            displacedItemInstanceId: displaced?.id ?? null,
          },
        };
      },
    });
  }

  unequip(input: {
    playerId: string;
    ownerId: string;
    commandId: string;
    expectedPlayerVersion: number;
    slot: AuthoredEquipmentSlot;
  }) {
    return this.commands.execute<
      { slot: AuthoredEquipmentSlot },
      { slot: AuthoredEquipmentSlot; itemInstanceId: string | null; itemId: string | null }
    >({
      playerId: input.playerId,
      ownerId: input.ownerId,
      commandId: input.commandId,
      commandType: "equipment.unequip",
      expectedPlayerVersion: input.expectedPlayerVersion,
      payload: { slot: input.slot },
      handler: async (tx, context, payload) => {
        const instance = await tx.itemInstance.findFirst({
          where: {
            playerId: context.playerId,
            location: "EQUIPPED",
            equippedSlot: payload.slot,
          },
          select: { id: true, itemId: true },
        });
        if (!instance) {
          return {
            outcome: { status: "failure" as const, code: "EQUIPMENT_SLOT_EMPTY", message: "Ebben a felszerelési helyben nincs tárgy." },
            data: { slot: payload.slot, itemInstanceId: null, itemId: null },
          };
        }

        await tx.itemInstance.update({
          where: { id: instance.id },
          data: { location: "INVENTORY", equippedSlot: null },
        });
        return {
          outcome: { status: "success" as const, code: "ITEM_UNEQUIPPED", message: "A tárgy visszakerült a táskába." },
          data: { slot: payload.slot, itemInstanceId: instance.id, itemId: instance.itemId },
        };
      },
    });
  }
}
