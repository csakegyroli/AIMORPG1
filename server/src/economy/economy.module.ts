import { Module } from "@nestjs/common";
import { PlayersModule } from "../players/players.module";
import { EconomyController } from "./economy.controller";
import { EconomyService } from "./economy.service";

@Module({
  imports: [PlayersModule],
  controllers: [EconomyController],
  providers: [EconomyService],
  exports: [EconomyService],
})
export class EconomyModule {}
