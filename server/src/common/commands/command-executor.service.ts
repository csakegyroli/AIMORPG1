import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
} from "@nestjs/common";
import { Prisma } from "@prisma/client";
import { PrismaService } from "../../prisma.service";
import { PlayerOwnershipService } from "../../players/player-ownership.service";
import { commandPayloadHash } from "./canonical-payload";
import type { DomainCommandResult, GameCommandResponse } from "./command-result.dto";

export type CommandContext = {
  playerId: string;
  ownerId: string;
  commandId: string;
  commandType: string;
  expectedPlayerVersion: number;
  playerVersion: number;
};

export type CommandHandler<TPayload, TResult> = (
  tx: Prisma.TransactionClient,
  context: CommandContext,
  payload: TPayload,
) => Promise<DomainCommandResult<TResult>>;

export type ExecuteCommandInput<TPayload, TResult> = {
  playerId: string;
  ownerId: string;
  commandId: string;
  commandType: string;
  expectedPlayerVersion: number;
  payload: TPayload;
  handler: CommandHandler<TPayload, TResult>;
};

@Injectable()
export class CommandExecutorService {
  private static readonly MAX_TRANSACTION_ATTEMPTS = 3;

  constructor(
    private readonly prisma: PrismaService,
    private readonly ownership: PlayerOwnershipService,
  ) {}

  async execute<TPayload, TResult>(
    input: ExecuteCommandInput<TPayload, TResult>,
  ): Promise<GameCommandResponse<TResult>> {
    await this.ownership.requireOwnedPlayer(input.playerId, input.ownerId);
    const payloadHash = commandPayloadHash({
      commandType: input.commandType,
      playerId: input.playerId,
      payload: input.payload,
    });

    const previous = await this.findCommitted(input.playerId, input.commandId);
    if (previous) return this.replayOrCollision(previous, input, payloadHash);

    for (let attempt = 1; attempt <= CommandExecutorService.MAX_TRANSACTION_ATTEMPTS; attempt += 1) {
      try {
        return await this.prisma.$transaction(async (tx) => {
          // The unique reservation is transaction-local; a committed PENDING row cannot exist.
          await tx.idempotencyRecord.create({
            data: {
              playerId: input.playerId,
              commandId: input.commandId,
              commandType: input.commandType,
              payloadHash,
            },
          });

          const updated = await tx.$queryRaw<Array<{ version: number }>>(Prisma.sql`
            UPDATE "PlayerCharacter"
            SET "version" = "version" + 1,
                "updatedAt" = NOW()
            WHERE "id" = ${input.playerId}
              AND "ownerId" = ${input.ownerId}
              AND "version" = ${input.expectedPlayerVersion}
            RETURNING "version"
          `);

          if (updated.length !== 1) {
            const stillOwned = await tx.playerCharacter.findFirst({
              where: { id: input.playerId, ownerId: input.ownerId },
              select: { id: true },
            });
            if (!stillOwned) throw new NotFoundException({ code: "PLAYER_NOT_FOUND" });
            throw new ConflictException({ code: "PLAYER_VERSION_CONFLICT" });
          }

          const playerVersion = updated[0].version;
          const domainResult = await input.handler(
            tx,
            {
              playerId: input.playerId,
              ownerId: input.ownerId,
              commandId: input.commandId,
              commandType: input.commandType,
              expectedPlayerVersion: input.expectedPlayerVersion,
              playerVersion,
            },
            input.payload,
          );

          const response: GameCommandResponse<TResult> = {
            commandId: input.commandId,
            replayed: false,
            playerVersion,
            serverTime: new Date().toISOString(),
            outcome: domainResult.outcome,
            data: domainResult.data,
          };

          await tx.idempotencyRecord.update({
            where: {
              playerId_commandId: {
                playerId: input.playerId,
                commandId: input.commandId,
              },
            },
            data: { resultJson: response as Prisma.InputJsonValue },
          });

          return response;
        }, {
          isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
          maxWait: 10_000,
          timeout: 30_000,
        });
      } catch (error) {
        if (this.isKnownRequestError(error, "P2002")) {
          // The competing unique insert has resolved. Read only after this transaction rolls back.
          const committed = await this.findCommitted(input.playerId, input.commandId);
          if (committed) return this.replayOrCollision(committed, input, payloadHash);
          throw error;
        }

        if (this.isKnownRequestError(error, "P2034") && attempt < CommandExecutorService.MAX_TRANSACTION_ATTEMPTS) {
          const committed = await this.findCommitted(input.playerId, input.commandId);
          if (committed) return this.replayOrCollision(committed, input, payloadHash);
          continue; // Same command ID and expected version; never refresh the CAS token automatically.
        }

        throw error;
      }
    }

    throw new InternalServerErrorException({ code: "COMMAND_RETRY_EXHAUSTED" });
  }

  private async findCommitted(playerId: string, commandId: string) {
    return this.prisma.idempotencyRecord.findUnique({
      where: { playerId_commandId: { playerId, commandId } },
      select: { commandType: true, payloadHash: true, resultJson: true },
    });
  }

  private replayOrCollision<TPayload, TResult>(
    record: { commandType: string; payloadHash: string; resultJson: Prisma.JsonValue | null },
    input: ExecuteCommandInput<TPayload, TResult>,
    payloadHash: string,
  ): GameCommandResponse<TResult> {
    if (record.commandType !== input.commandType || record.payloadHash !== payloadHash) {
      throw new ConflictException({ code: "COMMAND_ID_COLLISION" });
    }
    if (!record.resultJson || typeof record.resultJson !== "object" || Array.isArray(record.resultJson)) {
      throw new InternalServerErrorException({ code: "IDEMPOTENCY_RESULT_MISSING" });
    }
    return {
      ...(record.resultJson as unknown as GameCommandResponse<TResult>),
      replayed: true,
    };
  }

  private isKnownRequestError(error: unknown, code: string): boolean {
    return error instanceof Prisma.PrismaClientKnownRequestError && error.code === code;
  }
}
