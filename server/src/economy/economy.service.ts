import { Injectable, UnprocessableEntityException } from "@nestjs/common";
import { Prisma } from "@prisma/client";
import type { CurrencyCode } from "@prisma/client";
import { PlayerOwnershipService } from "../players/player-ownership.service";
import { PrismaService } from "../prisma.service";

export type CurrencyMutationInput = {
  playerId: string;
  currency: CurrencyCode;
  amount: number;
  reasonCode: string;
  referenceType?: string;
  referenceId?: string;
  commandId: string;
};

@Injectable()
export class EconomyService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ownership: PlayerOwnershipService,
  ) {}

  async getBalances(playerId: string, ownerId: string) {
    await this.ownership.requireOwnedPlayer(playerId, ownerId);
    const accounts = await this.prisma.currencyAccount.findMany({
      where: { playerId },
      select: { currency: true, balance: true, version: true },
    });
    const balances = { GOLD: 0, DIAMOND: 0 };
    for (const account of accounts) balances[account.currency] = account.balance;
    return { balances, accounts };
  }

  async getLedger(playerId: string, ownerId: string, limit = 50, cursor?: string) {
    await this.ownership.requireOwnedPlayer(playerId, ownerId);
    const pageSize = Number.isInteger(limit) ? Math.min(100, Math.max(1, limit)) : 50;
    const entries = await this.prisma.currencyLedgerEntry.findMany({
      where: { playerId },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take: pageSize,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        currency: true,
        delta: true,
        balanceAfter: true,
        reasonCode: true,
        referenceType: true,
        referenceId: true,
        commandId: true,
        createdAt: true,
      },
    });
    return {
      entries,
      nextCursor: entries.length === pageSize ? entries[entries.length - 1].id : null,
    };
  }

  async debit(tx: Prisma.TransactionClient, input: CurrencyMutationInput): Promise<number> {
    this.validateMutation(input);
    const rows = await tx.$queryRaw<Array<{ balance: number }>>(Prisma.sql`
      UPDATE "CurrencyAccount"
      SET "balance" = "balance" - ${input.amount},
          "version" = "version" + 1,
          "updatedAt" = NOW()
      WHERE "playerId" = ${input.playerId}
        AND "currency" = ${input.currency}::"CurrencyCode"
        AND "balance" >= ${input.amount}
      RETURNING "balance"
    `);
    if (rows.length !== 1) {
      const account = await tx.currencyAccount.findUnique({
        where: { playerId_currency: { playerId: input.playerId, currency: input.currency } },
        select: { id: true },
      });
      if (!account) throw new UnprocessableEntityException({ code: "CURRENCY_ACCOUNT_MISSING" });
      throw new UnprocessableEntityException({ code: "INSUFFICIENT_FUNDS" });
    }
    const balanceAfter = rows[0].balance;
    await tx.currencyLedgerEntry.create({
      data: {
        playerId: input.playerId,
        currency: input.currency,
        delta: -input.amount,
        balanceAfter,
        reasonCode: input.reasonCode,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        commandId: input.commandId,
      },
    });
    return balanceAfter;
  }

  async credit(tx: Prisma.TransactionClient, input: CurrencyMutationInput): Promise<number> {
    this.validateMutation(input);
    const rows = await tx.$queryRaw<Array<{ balance: number }>>(Prisma.sql`
      UPDATE "CurrencyAccount"
      SET "balance" = "balance" + ${input.amount},
          "version" = "version" + 1,
          "updatedAt" = NOW()
      WHERE "playerId" = ${input.playerId}
        AND "currency" = ${input.currency}::"CurrencyCode"
        AND "balance" <= 2147483647 - ${input.amount}
      RETURNING "balance"
    `);
    if (rows.length !== 1) {
      const account = await tx.currencyAccount.findUnique({
        where: { playerId_currency: { playerId: input.playerId, currency: input.currency } },
        select: { id: true },
      });
      if (!account) throw new UnprocessableEntityException({ code: "CURRENCY_ACCOUNT_MISSING" });
      throw new UnprocessableEntityException({ code: "CURRENCY_BALANCE_LIMIT" });
    }
    const balanceAfter = rows[0].balance;
    await tx.currencyLedgerEntry.create({
      data: {
        playerId: input.playerId,
        currency: input.currency,
        delta: input.amount,
        balanceAfter,
        reasonCode: input.reasonCode,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        commandId: input.commandId,
      },
    });
    return balanceAfter;
  }

  private validateMutation(input: CurrencyMutationInput) {
    if (!Number.isSafeInteger(input.amount) || input.amount <= 0 || input.amount > 2_147_483_647) {
      throw new UnprocessableEntityException({ code: "INVALID_CURRENCY_AMOUNT" });
    }
    if (!input.reasonCode || input.reasonCode.length > 64) {
      throw new UnprocessableEntityException({ code: "INVALID_CURRENCY_REASON" });
    }
    if (input.referenceType && input.referenceType.length > 64) {
      throw new UnprocessableEntityException({ code: "INVALID_CURRENCY_REFERENCE" });
    }
    if (input.referenceId && input.referenceId.length > 100) {
      throw new UnprocessableEntityException({ code: "INVALID_CURRENCY_REFERENCE" });
    }
    if (!input.commandId || input.commandId.length > 100) {
      throw new UnprocessableEntityException({ code: "INVALID_COMMAND_ID" });
    }
  }
}
