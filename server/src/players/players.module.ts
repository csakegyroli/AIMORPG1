import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { PlayerOwnershipService } from "./player-ownership.service";
import { PlayersController } from "./players.controller";

@Module({
  imports: [AuthModule],
  controllers: [PlayersController],
  providers: [PlayerOwnershipService],
  exports: [PlayerOwnershipService, AuthModule],
})
export class PlayersModule {}
