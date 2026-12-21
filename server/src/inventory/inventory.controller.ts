import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req, UseGuards } from "@nestjs/common";
import type { AuthenticatedRequest } from "../auth/session-auth.guard";
import { SessionAuthGuard } from "../auth/session-auth.guard";
import { ConsumeItemCommandDto } from "./dto/consume-command.dto";
import { InventoryService } from "./inventory.service";

@Controller("game/players/:playerId")
@UseGuards(SessionAuthGuard)
export class InventoryController {
  constructor(private readonly inventory: InventoryService) {}

  @Get("inventory")
  getInventory(@Req() req: AuthenticatedRequest, @Param("playerId") playerId: string) {
    return this.inventory.getInventory(playerId, req.authUser.id);
  }

  @Post("commands/inventory/consume")
  @HttpCode(HttpStatus.OK)
  consume(
    @Req() req: AuthenticatedRequest,
    @Param("playerId") playerId: string,
    @Body() body: ConsumeItemCommandDto,
  ) {
    return this.inventory.consume({
      playerId,
      ownerId: req.authUser.id,
      commandId: body.commandId,
      expectedPlayerVersion: body.expectedPlayerVersion,
      itemInstanceId: body.payload.itemInstanceId,
    });
  }
}
