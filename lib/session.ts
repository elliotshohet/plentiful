import { randomUUID } from "node:crypto";
import { auth } from "./auth";
import { prisma } from "./prisma";
import { AppError } from "./http";
import type { DemoRole } from "./demo-roles";
// Link the verified email to the existing canonical account. Never copy balances.
export async function sessionIdentity(headers: Headers) {
  const session = await auth.api.getSession({ headers });
  if (!session) return null;
  return prisma.$transaction(
    async (tx) => {
      await tx.$queryRaw`SELECT id FROM auth_user WHERE id=${session.user.id} FOR UPDATE`;
      const linked = await tx.customer.findUnique({
        where: { authUserId: session.user.id },
      });
      if (linked) return linked;
      const existing = await tx.customer.findFirst({
        where: { email: { equals: session.user.email, mode: "insensitive" } },
      });
      if (existing) {
        if (existing.authUserId && existing.authUserId !== session.user.id)
          throw new AppError(
            409,
            "IDENTITY_CONFLICT",
            "This account is already linked to another sign-in.",
          );
        return tx.customer.update({
          where: { id: existing.id },
          data: { authUserId: session.user.id },
        });
      }
      const name =
        session.user.name?.trim() ||
        session.user.email.split("@")[0].replace(/[._-]/g, " ");
      const customer = await tx.customer.create({
        data: {
          id: "account-" + randomUUID(),
          email: session.user.email.toLowerCase(),
          name,
          authUserId: session.user.id,
        },
      });
      await tx.rewardLedger.create({
        data: { customerId: customer.id, amount: 0, kind: "opening" },
      });
      return customer;
    },
    { timeout: 10000 },
  );
}
export async function requireIdentity(request: Request, role?: DemoRole) {
  const account = await sessionIdentity(request.headers);
  if (!account)
    throw new AppError(401, "SIGN_IN_REQUIRED", "Sign in to continue.");
  if (role && account.role !== role)
    throw new AppError(
      403,
      "WORKSPACE_FORBIDDEN",
      "This account cannot access that workspace.",
    );
  return account;
}
export async function requireOwnAccount(request: Request, id: string) {
  const account = await requireIdentity(request);
  if (account.id !== id)
    throw new AppError(404, "ACCOUNT_NOT_FOUND", "Account not found.");
  return account;
}
