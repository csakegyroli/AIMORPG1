-- Additive legacy snapshot identity. The source JSON remains the immutable snapshot payload.
ALTER TABLE "GameSave" ADD COLUMN "snapshotFingerprint" CHAR(64);
CREATE UNIQUE INDEX "GameSave_ownerId_characterId_snapshotFingerprint_key"
  ON "GameSave"("ownerId", "characterId", "snapshotFingerprint");
