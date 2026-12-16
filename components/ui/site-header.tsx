"use client";
import Link from "next/link";
import { useState } from "react";
import {
  Menu,
  X,
  ShoppingBag,
  UserRound,
  Store,
  ShieldCheck,
} from "lucide-react";
import { Wordmark } from "./wordmark";
import { Button } from "./button";
const workspaces = [
  { href: "/demo", name: "Demo tools", icon: ShieldCheck },
  { href: "/", name: "Shop", icon: ShoppingBag },
  { href: "/account", name: "Account", icon: UserRound },
  { href: "/merchant", name: "Merchant", icon: Store },
  { href: "/admin", name: "Admin", icon: ShieldCheck },
];
export function SiteHeader({ children }: { children?: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <header className="site-header">
      <Link href="/" aria-label="Plentiful home">
        <Wordmark className="w-[135px] sm:w-[155px]" />
      </Link>
      <nav aria-label="Demo workspaces" className="hidden lg:flex">
        {workspaces.map(({ href, name, icon: Icon }) => (
          <Button key={href} asChild>
            <Link href={href}>
              <Icon size={16} aria-hidden="true" />
              {name}
            </Link>
          </Button>
        ))}
      </nav>
      <div className="flex flex-wrap items-center gap-2">
        {children}
        <Button
          className="lg:hidden"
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
          className="grid w-full grid-cols-2 gap-2 lg:hidden"
        >
          {workspaces.map(({ href, name, icon: Icon }) => (
            <Button key={href} asChild>
              <Link href={href} onClick={() => setOpen(false)}>
                <Icon size={17} aria-hidden="true" />
                {name}
              </Link>
            </Button>
          ))}
        </nav>
      )}
    </header>
  );
}
