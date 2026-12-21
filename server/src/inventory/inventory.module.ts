import { Module } from "@nestjs/common";
import { CatalogModule } from "../catalog/catalog.module";
import { CommandsModule } from "../common/commands/commands.module";
import { PlayersModule } from "../players/players.module";
import { InventoryController } from "./inventory.controller";
import { InventoryService } from "./inventory.service";

@Module({
  imports: [CatalogModule, CommandsModule, PlayersModule],
  controllers: [InventoryController],
  providers: [InventoryService],
  exports: [InventoryService],
})
export class InventoryModule {}
