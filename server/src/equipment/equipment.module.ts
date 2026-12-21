import { Module } from "@nestjs/common";
import { CatalogModule } from "../catalog/catalog.module";
import { CommandsModule } from "../common/commands/commands.module";
import { PlayersModule } from "../players/players.module";
import { EquipmentController } from "./equipment.controller";
import { EquipmentService } from "./equipment.service";

@Module({
  imports: [CatalogModule, CommandsModule, PlayersModule],
  controllers: [EquipmentController],
  providers: [EquipmentService],
  exports: [EquipmentService],
})
export class EquipmentModule {}
