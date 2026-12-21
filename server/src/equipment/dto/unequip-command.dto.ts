import { Type } from "class-transformer";
import { IsIn, ValidateNested } from "class-validator";
import { GameCommandEnvelopeDto } from "../../common/commands/command-envelope.dto";

const EQUIPMENT_SLOTS = ["weapon", "shield", "armor", "accessory", "boots"] as const;

export class UnequipPayloadDto {
  @IsIn(EQUIPMENT_SLOTS)
  slot!: (typeof EQUIPMENT_SLOTS)[number];
}

export class UnequipCommandDto extends GameCommandEnvelopeDto {
  @ValidateNested()
  @Type(() => UnequipPayloadDto)
  declare override payload: UnequipPayloadDto;
}
