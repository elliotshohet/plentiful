-- Authentication is additive: no account, payment, bill, or reward history is rewritten.
CREATE TABLE auth_user (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE,
 "emailVerified" BOOLEAN NOT NULL DEFAULT FALSE, image TEXT,
 "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT NOW(), "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX auth_user_email_lower ON auth_user(lower(email));
CREATE TABLE auth_session (
 id TEXT PRIMARY KEY, "expiresAt" TIMESTAMPTZ(3) NOT NULL, token TEXT NOT NULL UNIQUE,
 "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT NOW(), "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT NOW(),
 "ipAddress" TEXT, "userAgent" TEXT, "userId" TEXT NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE
);
CREATE INDEX auth_session_user_id ON auth_session("userId");
CREATE TABLE auth_account (
 id TEXT PRIMARY KEY, "accountId" TEXT NOT NULL, "providerId" TEXT NOT NULL,
 "userId" TEXT NOT NULL REFERENCES auth_user(id) ON DELETE CASCADE,
 "accessToken" TEXT,"refreshToken" TEXT,"idToken" TEXT,"accessTokenExpiresAt" TIMESTAMPTZ(3),
 "refreshTokenExpiresAt" TIMESTAMPTZ(3),scope TEXT,password TEXT,
 "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT NOW(), "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT NOW()
);
CREATE INDEX auth_account_user_id ON auth_account("userId");
CREATE TABLE auth_verification (
 id TEXT PRIMARY KEY, identifier TEXT NOT NULL, value TEXT NOT NULL, "expiresAt" TIMESTAMPTZ(3) NOT NULL,
 "createdAt" TIMESTAMPTZ(3) NOT NULL DEFAULT NOW(), "updatedAt" TIMESTAMPTZ(3) NOT NULL DEFAULT NOW()
);
CREATE INDEX auth_verification_identifier ON auth_verification(identifier);
ALTER TABLE customers ADD COLUMN auth_user_id TEXT UNIQUE REFERENCES auth_user(id);
