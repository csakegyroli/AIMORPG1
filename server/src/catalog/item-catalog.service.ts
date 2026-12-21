import { Injectable } from "@nestjs/common";
import { ITEMS } from "./item-catalog.generated";

export type AuthoredItemDefinition = (typeof ITEMS)[number];
export type AuthoredEquipmentSlot = "weapon" | "shield" | "armor" | "accessory" | "boots";

@Injectable()
export class ItemCatalogService {
  private readonly byId = new Map<string, AuthoredItemDefinition>(
    ITEMS.map((item) => [item.id, item]),
  );

  get(itemId: string): AuthoredItemDefinition | null {
    return this.byId.get(itemId) ?? null;
  }

  require(itemId: string): AuthoredItemDefinition {
    const item = this.get(itemId);
    if (!item) throw new Error(`Unknown authored item ID: ${itemId}`);
    return item;
  }

  get size(): number {
    return this.byId.size;
  }

  equipmentSlot(item: AuthoredItemDefinition): AuthoredEquipmentSlot | null {
    const slot = item.slot ?? (item.type === "consumable" ? undefined : item.type);
    return slot === "weapon" || slot === "shield" || slot === "armor" || slot === "accessory" || slot === "boots"
      ? slot
      : null;
  }

  isProtected(item: AuthoredItemDefinition): boolean {
    return item.questItem === true || item.legalStatus === "evidence";
  }
}
