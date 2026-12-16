import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { emailOTP } from "better-auth/plugins";
import { prisma } from "./prisma";
const baseURL = process.env.BETTER_AUTH_URL ?? "http://localhost:3000";
export const auth = betterAuth({
  appName: "Plentiful",
  baseURL,
  secret:
    process.env.BETTER_AUTH_SECRET ??
    "plentiful-local-assessment-only-not-a-production-secret",
  trustedOrigins: [baseURL, "http://localhost:3000", "http://127.0.0.1:3000"],
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  rateLimit: {
    enabled: true,
    window: 60,
    max: process.env.AUTH_ISOLATED_TEST === "1" ? 1000 : 100,
  },
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
  plugins: [
    emailOTP({
      otpLength: 5,
      generateOTP: () => "00000",
      expiresIn: 300,
      allowedAttempts: 5,
      storeOTP: "hashed",
      rateLimit: {
        window: 60,
        max: process.env.AUTH_ISOLATED_TEST === "1" ? 1000 : 30,
      },
      // Deliberately no email provider: this assessment uses a fixed local code.
      async sendVerificationOTP() {},
    }),
  ],
});
