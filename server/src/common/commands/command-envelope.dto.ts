import { IsInt, IsObject, IsUUID, Min } from "class-validator";

export class GameCommandEnvelopeDto {
  @IsUUID("4")
  commandId!: string;

  @IsInt()
  @Min(1)
  expectedPlayerVersion!: number;

  @IsObject()
  payload!: object;
}

export type GameCommand<TPayload> = {
  commandId: string;
  expectedPlayerVersion: number;
  payload: TPayload;
};
