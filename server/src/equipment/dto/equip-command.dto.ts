import { Type } from "class-transformer";
import { IsIn, IsString, Length, ValidateNested } from "class-validator";
import { GameCommandEnvelopeDto } from "../../common/commands/command-envelope.dto";

const EQUIPMENT_SLOTS = ["weapon", "shield", "armor", "accessory", "boots"] as const;

export class EquipPayloadDto {
  @IsString()
  @Length(1, 100)
  itemInstanceId!: string;

  @IsIn(EQUIPMENT_SLOTS)
  slot!: (typeof EQUIPMENT_SLOTS)[number];
}

export class EquipCommandDto extends GameCommandEnvelopeDto {
  @ValidateNested()
  @Type(() => EquipPayloadDto)
  declare override payload: EquipPayloadDto;
}
