export type DomainOutcome = {
  status: "success" | "partial" | "failure";
  code: string;
  message: string;
};

export type GameCommandResponse<TResult> = {
  commandId: string;
  replayed: boolean;
  playerVersion: number;
  serverTime: string;
  outcome: DomainOutcome;
  data: TResult;
};

export type DomainCommandResult<TResult> = {
  outcome: DomainOutcome;
  data: TResult;
};
