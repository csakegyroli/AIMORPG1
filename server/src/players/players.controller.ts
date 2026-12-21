import { Controller, Get, Param, Req, UseGuards } from "@nestjs/common";
import type { AuthenticatedRequest } from "../auth/session-auth.guard";
import { SessionAuthGuard } from "../auth/session-auth.guard";
import { PrismaService } from "../prisma.service";
import { PlayerOwnershipService } from "./player-ownership.service";

@Controller("game/players")
@UseGuards(SessionAuthGuard)
export class PlayersController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ownership: PlayerOwnershipService,
  ) {}

  @Get()
  async list(@Req() req: AuthenticatedRequest) {
    const players = await this.prisma.playerCharacter.findMany({
      where: { ownerId: req.authUser.id },
      orderBy: { updatedAt: "desc" },
      select: {
        id: true,
        name: true,
        avatarId: true,
        level: true,
        currentRegion: true,
        version: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    return { players };
  }

  @Get(":playerId")
  async getOne(@Req() req: AuthenticatedRequest, @Param("playerId") playerId: string) {
    await this.ownership.requireOwnedPlayer(playerId, req.authUser.id);
    const player = await this.prisma.playerCharacter.findFirst({
      where: { id: playerId, ownerId: req.authUser.id },
      select: {
        id: true,
        name: true,
        avatarId: true,
        level: true,
        xp: true,
        health: true,
        developmentPoints: true,
        currentRegion: true,
        baseStats: true,
        version: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    if (!player) {
      // Recheck ownership after the read to preserve the same 404 behavior.
      await this.ownership.requireOwnedPlayer(playerId, req.authUser.id);
    }
    return { player };
  }
}
