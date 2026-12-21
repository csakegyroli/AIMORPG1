import { Controller, Get, Param, Query, Req, UseGuards } from "@nestjs/common";
import type { AuthenticatedRequest } from "../auth/session-auth.guard";
import { SessionAuthGuard } from "../auth/session-auth.guard";
import { EconomyService } from "./economy.service";

@Controller("game/players/:playerId/economy")
@UseGuards(SessionAuthGuard)
export class EconomyController {
  constructor(private readonly economy: EconomyService) {}

  @Get("balances")
  getBalances(@Req() req: AuthenticatedRequest, @Param("playerId") playerId: string) {
    return this.economy.getBalances(playerId, req.authUser.id);
  }

  @Get("ledger")
  getLedger(
    @Req() req: AuthenticatedRequest,
    @Param("playerId") playerId: string,
    @Query("limit") limit?: string,
    @Query("cursor") cursor?: string,
  ) {
    const parsedLimit = limit === undefined ? 50 : Number(limit);
    return this.economy.getLedger(playerId, req.authUser.id, parsedLimit, cursor);
  }
}
