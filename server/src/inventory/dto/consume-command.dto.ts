import { Type } from "class-transformer";
import { IsString, Length, ValidateNested } from "class-validator";
import { GameCommandEnvelopeDto } from "../../common/commands/command-envelope.dto";

export class ConsumeItemPayloadDto {
  @IsString()
  @Length(1, 100)
  itemInstanceId!: string;
}

export class ConsumeItemCommandDto extends GameCommandEnvelopeDto {
  @ValidateNested()
  @Type(() => ConsumeItemPayloadDto)
  declare override payload: ConsumeItemPayloadDto;
}
