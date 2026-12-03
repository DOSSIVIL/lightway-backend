ALTER TABLE users
  ADD COLUMN IF NOT EXISTS "mobileConsentVersion" varchar(50),
  ADD COLUMN IF NOT EXISTS "mobileConsentAt" timestamptz,
  ADD COLUMN IF NOT EXISTS "mobileProfileCompleted" boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "vehicleType" varchar(20);
