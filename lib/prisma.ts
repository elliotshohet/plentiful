import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "./generated/prisma/client";
const state = globalThis as unknown as { prisma?: PrismaClient };
export const prisma = (state.prisma ??= new PrismaClient({
  adapter: new PrismaPg({
    connectionString:
      process.env.DATABASE_URL ??
      "postgresql://gather:gather@localhost:5432/gather",
    max: 10,
    connectionTimeoutMillis: 3000,
    idleTimeoutMillis: 10000,
    statement_timeout: 5000,
    lock_timeout: 3000,
  }),
}));
