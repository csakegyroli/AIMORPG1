import { Module } from "@nestjs/common";
import { CatalogModule } from "../catalog/catalog.module";
import { AuthModule } from "../auth/auth.module";
import { LegacyImportController } from "./legacy-import.controller";
import { LegacyImportService } from "./legacy-import.service";

@Module({
  imports: [CatalogModule, AuthModule],
  controllers: [LegacyImportController],
  providers: [LegacyImportService],
  exports: [LegacyImportService],
})
export class LegacyImportModule {}
