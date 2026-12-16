import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";
import { databaseURL } from "./server-config";
const state = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = (state.prisma ??= new PrismaClient({
  adapter: new PrismaPg({
    connectionString: databaseURL(),
    max: process.env.VERCEL === "1" ? 2 : 10,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 10000,
    statement_timeout: 5000,
    lock_timeout: 3000,
  }),
}));
