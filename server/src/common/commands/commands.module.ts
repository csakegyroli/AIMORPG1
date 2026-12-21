import { Module } from "@nestjs/common";
import { PlayersModule } from "../../players/players.module";
import { CommandExecutorService } from "./command-executor.service";

@Module({
  imports: [PlayersModule],
  providers: [CommandExecutorService],
  exports: [CommandExecutorService],
})
export class CommandsModule {}
