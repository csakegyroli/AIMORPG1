import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { ThrottlerGuard, ThrottlerModule } from "@nestjs/throttler";
import { AuthModule } from "./auth/auth.module";
import { OriginGuard } from "./auth/origin.guard";
import { CatalogModule } from "./catalog/catalog.module";
import { CommandsModule } from "./common/commands/commands.module";
import { EconomyModule } from "./economy/economy.module";
import { EquipmentModule } from "./equipment/equipment.module";
import { InventoryModule } from "./inventory/inventory.module";
import { LegacyImportModule } from "./legacy-import/legacy-import.module";
import { PlayersModule } from "./players/players.module";
import { PrismaModule } from "./prisma/prisma.module";
import { GameController } from "./game/game.controller";
import { AiController } from "./ai/ai.controller";
import { AiService } from "./ai/ai.service";
import { SystemController } from "./system/system.controller";

@Module({
  imports: [
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    PrismaModule,
    AuthModule,
    CatalogModule,
    PlayersModule,
    CommandsModule,
    InventoryModule,
    EquipmentModule,
    EconomyModule,
    LegacyImportModule,
  ],
  controllers: [GameController, AiController, SystemController],
  providers: [
    AiService,
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: OriginGuard },
  ],
})
export class AppModule {}
