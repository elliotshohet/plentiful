type Environment = Record<string, string | undefined>;
const localDatabase = "postgresql://gather:gather@localhost:5432/gather";
const localSecret = "plentiful-local-assessment-only-not-a-production-secret";
function hosted(env: Environment) {
  return env.VERCEL === "1";
}
function localHost(host: string) {
  return ["localhost", "127.0.0.1", "[::1]"].includes(host);
}
export function databaseURL(env: Environment = process.env) {
  const value = env.DATABASE_URL;
  if (hosted(env) && !value)
    throw new Error("Configure a hosted PostgreSQL DATABASE_URL in Vercel.");
  let url: URL;
  try {
    url = new URL(value ?? localDatabase);
  } catch {
    throw new Error("DATABASE_URL must be a valid PostgreSQL URL.");
  }
  if (!["postgres:", "postgresql:"].includes(url.protocol))
    throw new Error("DATABASE_URL must use PostgreSQL.");
  if (hosted(env) && localHost(url.hostname))
    throw new Error(
      "Vercel requires a hosted PostgreSQL database, not localhost.",
    );
  return value ?? localDatabase;
}
function origin(value: string, env: Environment) {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error("Configure a valid authentication origin.");
  }
  if (!["http:", "https:"].includes(url.protocol))
    throw new Error("Authentication origin must use HTTP or HTTPS.");
  if (hosted(env) && (url.protocol !== "https:" || localHost(url.hostname)))
    throw new Error("Vercel authentication requires a public HTTPS origin.");
  return url.origin;
}
export function authConfiguration(env: Environment = process.env) {
  const deployment = env.VERCEL_URL ? "https://" + env.VERCEL_URL : undefined;
  const production = env.VERCEL_PROJECT_PRODUCTION_URL
    ? "https://" + env.VERCEL_PROJECT_PRODUCTION_URL
    : undefined;
  const selected =
    env.BETTER_AUTH_URL ??
    (env.VERCEL_ENV === "production"
      ? (production ?? deployment)
      : deployment) ??
    "http://localhost:3000";
  const baseURL = origin(selected, env);
  const secret = env.BETTER_AUTH_SECRET ?? localSecret;
  if (
    hosted(env) &&
    (!env.BETTER_AUTH_SECRET || secret === localSecret || secret.length < 32)
  )
    throw new Error(
      "Set a unique BETTER_AUTH_SECRET of at least 32 characters in Vercel.",
    );
  const candidates = [
    baseURL,
    ...(hosted(env)
      ? [deployment, production]
      : ["http://localhost:3000", "http://127.0.0.1:3000"]),
  ];
  return {
    baseURL,
    secret,
    trustedOrigins: [
      ...new Set(
        candidates
          .filter((v): v is string => Boolean(v))
          .map((v) => origin(v, env)),
      ),
    ],
  };
}
