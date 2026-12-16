"use client";
import Link from "next/link";
import { AccountPanel } from "@/components/marketplace/account-panel";
import { roleHome } from "@/lib/demo-roles";
import { useRouter, usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Menu,
  Info,
  CircleHelp,
  Headphones,
  Wallet,
  X,
  ShoppingBag,
  UserRound,
  Store,
  ShieldCheck,
  LogOut,
} from "lucide-react";
import { Wordmark } from "./wordmark";
import { Button } from "./button";
import { money } from "@/lib/format";
import { useAccount } from "@/lib/use-account";
export function SiteHeader({ children }: { children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const router = useRouter();
  const [signIn, setSignIn] = useState<"user" | "merchant" | "admin" | null>(
    null,
  );
  useEffect(() => {
    const mode = new URLSearchParams(location.search).get("signin");
    if (mode === "user" || mode === "merchant" || mode === "admin")
      setSignIn(mode);
  }, [pathname]);
  function closeSignIn() {
    setSignIn(null);
    const url = new URL(location.href);
    url.searchParams.delete("signin");
    url.searchParams.delete("next");
    window.history.replaceState({}, "", url);
  }

  const { account, changeAccount } = useAccount();
  const workspaces =
    account?.role === "admin"
      ? [{ href: "/admin", name: "Overview", icon: ShieldCheck }]
      : account?.role === "merchant"
        ? [{ href: "/merchant", name: "Merchant payments", icon: Store }]
        : [
            { href: "/", name: "Shop", icon: ShoppingBag },
            ...(account
              ? [{ href: "/orders", name: "Orders", icon: ShoppingBag }]
              : []),
            ...(account
              ? [{ href: "/account", name: "Account", icon: UserRound }]
              : []),
          ];
  const links = [
    ...workspaces,
    { href: "/about", name: "About", icon: Info },
    { href: "/faq", name: "FAQ", icon: CircleHelp },
    { href: "/contact", name: "Support", icon: Headphones },
  ];
  return (
    <header className="site-header">
      <Link href="/" aria-label="Plentiful home">
        <Wordmark className="w-[135px] sm:w-[155px]" />
      </Link>
      <nav aria-label="Main navigation" className="hidden xl:flex">
        {links.map(({ href, name, icon: Icon }) => (
          <Button key={href} asChild>
            <Link
              href={href}
              aria-current={pathname === href ? "page" : undefined}
            >
              <Icon size={16} aria-hidden="true" />
              {name}
            </Link>
          </Button>
        ))}
      </nav>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        {!account && (
          <Button className="wallet-button" onClick={() => setSignIn("user")}>
            <UserRound size={17} />
            Sign in
          </Button>
        )}
        {!children && account?.role === "customer" && (
          <Button asChild className="wallet-button">
            <Link href="/account?section=Wallet">
              <Wallet size={17} />
              <span>Rewards {money(account.balance)}</span>
            </Link>
          </Button>
        )}
        {account && (
          <>
            {account.role !== "customer" && (
              <span className="max-w-40 truncate text-sm font-semibold">
                {account.name}
              </span>
            )}
            <Button
              aria-label="Sign out"
              onClick={async () => {
                if (await changeAccount(null)) location.assign("/account");
              }}
            >
              <LogOut size={17} />
              <span className="sr-only sm:not-sr-only">Sign out</span>
            </Button>
          </>
        )}
        <Button
          className="xl:hidden"
          aria-expanded={open}
          aria-controls="mobile-navigation"
          aria-label={open ? "Close navigation" : "Open navigation"}
          onClick={() => setOpen(!open)}
        >
          {open ? <X /> : <Menu />}
        </Button>
      </div>
      {open && (
        <nav
          id="mobile-navigation"
          aria-label="Mobile workspaces"
          className="grid w-full grid-cols-2 gap-2 xl:hidden"
        >
          {links.map(({ href, name, icon: Icon }) => (
            <Button key={href} asChild>
              <Link
                href={href}
                aria-current={pathname === href ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                <Icon size={17} aria-hidden="true" />
                {name}
              </Link>
            </Button>
          ))}
        </nav>
      )}
      {signIn && !account && (
        <AccountPanel
          key={signIn}
          adminLogin={signIn === "admin"}
          initialEmail={
            signIn === "merchant" ? "merchant@example.test" : undefined
          }
          account={null}
          onChange={async (next) => {
            if (!next) return;
            const target = new URLSearchParams(location.search).get("next");
            await changeAccount(next);
            closeSignIn();
            if (next.role !== "customer") router.push(roleHome(next.role));
            else if (
              target &&
              /^\/(?:account(?:\?[^#]*)?|orders(?:\/[^/?#]+)?)$/.test(target)
            )
              router.push(target);
          }}
          onClose={closeSignIn}
          onReceipt={() => {}}
        />
      )}
    </header>
  );
}
