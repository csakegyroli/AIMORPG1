import { Injectable, NotFoundException } from "@nestjs/common";
import { PrismaService } from "../prisma.service";

export type OwnedPlayer = {
  id: string;
  ownerId: string;
  version: number;
};

@Injectable()
export class PlayerOwnershipService {
  constructor(private readonly prisma: PrismaService) {}

  async requireOwnedPlayer(playerId: string, authenticatedUserId: string): Promise<OwnedPlayer> {
    const player = await this.prisma.playerCharacter.findFirst({
      where: { id: playerId, ownerId: authenticatedUserId },
      select: { id: true, ownerId: true, version: true },
    });

    if (player) return player;

    // Unknown and foreign player IDs deliberately share one external response.
    // The internal audit reason is not exposed to the caller.
    const exists = await this.prisma.playerCharacter.findUnique({
      where: { id: playerId },
      select: { id: true },
    });
    if (exists) {
      await this.prisma.securityEvent.create({
        data: {
          userId: authenticatedUserId,
          eventType: "game.player_access_denied",
          detail: { reasonCode: "PLAYER_NOT_OWNED", playerId },
        },
      }).catch(() => undefined);
    }

    throw new NotFoundException({ code: "PLAYER_NOT_FOUND" });
  }
}
