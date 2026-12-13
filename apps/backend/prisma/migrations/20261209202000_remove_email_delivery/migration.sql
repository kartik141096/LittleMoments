ALTER TABLE "User" DROP COLUMN "emailVerifiedAt";

ALTER TABLE "UserPreference" DROP COLUMN "emailEnabled";

DROP TABLE "VerificationCode";

DROP TYPE "VerificationPurpose";
