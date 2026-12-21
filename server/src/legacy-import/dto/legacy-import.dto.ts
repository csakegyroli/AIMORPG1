import { IsIn, IsObject, IsOptional, IsString, Length } from "class-validator";

export class LegacyImportDto {
  @IsString()
  @Length(3, 160)
  legacySlotKey!: string;

  @IsIn(["cloud-save-slot", "documented-local-save-key", "owner-approved-mapping"])
  mappingSource!: "cloud-save-slot" | "documented-local-save-key" | "owner-approved-mapping";

  @IsString()
  @Length(8, 200)
  mappingNote!: string;

  @IsOptional()
  @IsString()
  @Length(1, 70)
  label?: string;

  @IsObject()
  snapshot!: Record<string, unknown>;
}
