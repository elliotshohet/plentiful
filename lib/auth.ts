import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { emailOTP } from "better-auth/plugins";
import { prisma } from "./prisma";
import { authConfiguration } from "./server-config";
const configuration = authConfiguration();
export const auth = betterAuth({
  appName: "Plentiful",
  ...configuration,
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
