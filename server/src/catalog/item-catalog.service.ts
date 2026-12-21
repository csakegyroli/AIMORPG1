import { Injectable } from "@nestjs/common";
import { ITEMS, type ServerAuthoredItemDefinition } from "./item-catalog.generated";

export type AuthoredItemDefinition = ServerAuthoredItemDefinition;
export type AuthoredEquipmentSlot = "weapon" | "shield" | "armor" | "accessory" | "boots";

@Injectable()
export class ItemCatalogService {
  private readonly byId = new Map<string, AuthoredItemDefinition>(
    ITEMS.map((item) => [item.id, item]),
  );

  get(itemId: string): AuthoredItemDefinition | null {
    return this.byId.get(itemId) ?? null;
  }

  getKnownIds(): string[] {
    return Array.from(this.byId.keys());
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
