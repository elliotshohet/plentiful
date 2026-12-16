"use client";
import { Button } from "./button";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useAccount } from "@/lib/use-account";
import { roleHome, type DemoRole } from "@/lib/demo-roles";
export function WorkspaceGate({
  role,
  allowGuest = false,
  children,
}: {
  role: DemoRole;
  allowGuest?: boolean;
  children: React.ReactNode;
}) {
  const { account, ready, error, refresh } = useAccount();
  const router = useRouter();
  const allowed = ready && (account ? account.role === role : allowGuest);
  useEffect(() => {
    if (!ready || error) return;
    if (account && account.role !== role)
      router.replace(roleHome(account.role));
    else if (!account && !allowGuest)
      router.replace(
        "/?signin=" +
          (role === "customer" ? "user" : role) +
          "&next=" +
          encodeURIComponent(location.pathname + location.search),
      );
  }, [ready, account?.role, allowGuest, role, error, router]);
  if (allowed) return children;
  return (
    <main id="main-content" tabIndex={-1} className="mx-auto max-w-xl p-6">
      <h1 className="text-2xl font-semibold">Opening your workspace</h1>
      {error ? (
        <p role="alert">
          {error}
          <Button className="underline" onClick={() => void refresh()}>
            Retry account load
          </Button>
        </p>
      ) : (
        <p role="status" className="mt-3">
          Checking your account…
        </p>
      )}
    </main>
  );
}
