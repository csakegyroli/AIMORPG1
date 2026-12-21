import { Body, Controller, Post, Req, UseGuards } from "@nestjs/common";
import type { AuthenticatedRequest } from "../auth/session-auth.guard";
import { SessionAuthGuard } from "../auth/session-auth.guard";
import { LegacyImportDto } from "./dto/legacy-import.dto";
import { LegacyImportService } from "./legacy-import.service";

@Controller("game/players")
@UseGuards(SessionAuthGuard)
export class LegacyImportController {
  constructor(private readonly legacyImport: LegacyImportService) {}

  @Post("import-legacy")
  importLegacy(@Req() req: AuthenticatedRequest, @Body() body: LegacyImportDto) {
    return this.legacyImport.importLegacy(req.authUser.id, body);
  }
}
