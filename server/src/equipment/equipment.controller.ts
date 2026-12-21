import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Req, UseGuards } from "@nestjs/common";
import type { AuthenticatedRequest } from "../auth/session-auth.guard";
import { SessionAuthGuard } from "../auth/session-auth.guard";
import type { AuthoredEquipmentSlot } from "../catalog/item-catalog.service";
import { EquipCommandDto } from "./dto/equip-command.dto";
import { UnequipCommandDto } from "./dto/unequip-command.dto";
import { EquipmentService } from "./equipment.service";

@Controller("game/players/:playerId")
@UseGuards(SessionAuthGuard)
export class EquipmentController {
  constructor(private readonly equipment: EquipmentService) {}

  @Get("equipment")
  getEquipment(@Req() req: AuthenticatedRequest, @Param("playerId") playerId: string) {
    return this.equipment.getEquipment(playerId, req.authUser.id);
  }

  @Post("commands/equipment/equip")
  @HttpCode(HttpStatus.OK)
  equip(
    @Req() req: AuthenticatedRequest,
    @Param("playerId") playerId: string,
    @Body() body: EquipCommandDto,
  ) {
    return this.equipment.equip({
      playerId,
      ownerId: req.authUser.id,
      commandId: body.commandId,
      expectedPlayerVersion: body.expectedPlayerVersion,
      itemInstanceId: body.payload.itemInstanceId,
      slot: body.payload.slot as AuthoredEquipmentSlot,
    });
  }

  @Post("commands/equipment/unequip")
  @HttpCode(HttpStatus.OK)
  unequip(
    @Req() req: AuthenticatedRequest,
    @Param("playerId") playerId: string,
    @Body() body: UnequipCommandDto,
  ) {
    return this.equipment.unequip({
      playerId,
      ownerId: req.authUser.id,
      commandId: body.commandId,
      expectedPlayerVersion: body.expectedPlayerVersion,
      slot: body.payload.slot as AuthoredEquipmentSlot,
    });
  }
}
