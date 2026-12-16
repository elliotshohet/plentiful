"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  MapPin,
  Search,
  Sparkles,
  Wallet,
  Coffee,
  Scissors,
  Heart,
  Dumbbell,
  Palette,
  Check,
  ShoppingBag,
} from "lucide-react";
import { Wordmark } from "@/components/ui/wordmark";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { mockMerchants } from "@/lib/mock-catalog";
import { AccountPanel } from "@/components/marketplace/account-panel";
import { PurchaseFlow, Receipt } from "@/components/marketplace/purchase-flow";
import { accountBalance, mockSessionKey, type Purchase } from "@/lib/contracts";
import { useAccount } from "@/lib/use-account";

const dollars = (value: number) =>
  (value / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
const categories = [
  { name: "All places", icon: MapPin },
  { name: "Food & drink", icon: Coffee },
  { name: "Beauty", icon: Scissors },
  { name: "Wellness", icon: Heart },
  { name: "Fitness", icon: Dumbbell },
  { name: "Experiences", icon: Palette },
];
const neighborhoods = [
  "Silver Lake",
  "Los Feliz",
  "Echo Park",
  "Koreatown",
  "Highland Park",
];
const descriptions: Record<string, string> = {
  Beauty: "A fresh look, a little time for you.",
  Wellness: "Slow down. You’re in good hands.",
  Fitness: "Find your movement, find your people.",
  Experiences: "Try something new around the corner.",
  "Food & drink": "Your next neighborhood favorite.",
};
type Merchant = (typeof mockMerchants)[number];
export default function Marketplace() {
  const router = useRouter();
  const [category, setCategory] = useState("All places");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Merchant | null>(null);
  const { account, error: accountError, refresh, changeAccount } = useAccount();
  const [accountOpen, setAccountOpen] = useState(false);
  const [receipt, setReceipt] = useState<Purchase | null>(null);
  const balance = account ? accountBalance(account) : 4200;
  useEffect(() => {
    if (!account) return;
    try {
      const pending = JSON.parse(
        sessionStorage.getItem("plentiful-pending") ?? "null",
      );
      if (pending?.customerId === account.id)
        setSelected(
          mockMerchants.find((m) => m.id === pending.merchantId) ?? null,
        );
    } catch {}
  }, [account?.id]);
  const merchants = mockMerchants.filter(
    (m) =>
      (category === "All places" || category === m.category) &&
      [m.name, ...m.items.map((i) => i.name)]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  function openMerchant(merchant: Merchant) {
    setSelected(merchant);
    if (!account) setAccountOpen(true);
  }
  return (
    <div className="new-market">
      <header className="market-header">
        <a href="/" aria-label="Plentiful home">
          <Wordmark className="w-[145px] sm:w-[170px]" />
        </a>
        <nav className="market-nav">
          <a href="#places">Explore</a>
          <a href="#how-it-works">How it works</a>
          <a href="/merchant">Merchant view</a>
        </nav>
        <div className="flex items-center gap-2">
          <Button
            className="wallet-button"
            onClick={() => router.push("/account")}
          >
            <Wallet size={17} />
            <span>
              {account
                ? account.avatar + " " + account.name.split(" ")[0] + " · "
                : "Sign in · Sample credit "}
              {dollars(balance)}
            </span>
          </Button>
        </div>
      </header>
      <main className="market-main">
        {accountError && (
          <p role="alert" className="my-4 text-danger">
            {accountError}
            <Button onClick={() => void refresh()}>Retry account load</Button>
          </p>
        )}
        <section className="market-hero">
          <div className="hero-copy">
            <span className="neighborhood-label">
              <MapPin size={14} /> Made for Los Angeles
            </span>
            <h1>
              Your local favorites.
              <br />
              <em>A little more rewarding.</em>
            </h1>
            <p>
              Good coffee. A fresh cut. Your favorite class.
              <br className="hidden sm:block" /> Get 30% back in credit when you
              pay by card.
            </p>
            <Button asChild className="market-primary">
              <a href="#places">
                Find your next favorite <ArrowRight size={18} />
              </a>
            </Button>
            <div className="hero-proof">
              <span className="proof-icons">
                <Coffee />
                <Scissors />
                <Dumbbell />
              </span>
              <span>20 independent places. One rewarding neighborhood.</span>
            </div>
          </div>
          <div
            className="hero-scene"
            aria-label="Examples of local shopping and cashback"
          >
            <div className="scene-orbit" />
            <div className="scene-card scene-coffee">
              <Coffee size={40} />
              <span>DAYBREAK COFFEE</span>
              <strong>
                Your morning,
                <br />
                made better.
              </strong>
              <div>
                House blend beans <b>$18.50</b>
              </div>
            </div>
            <div className="scene-card scene-studio">
              <Scissors size={30} />
              <span>JUNIPER HAIR CO.</span>
              <strong>A fresh start.</strong>
              <div>
                Cut & blowout <b>$78.00</b>
              </div>
            </div>
            <div className="scene-reward">
              <span className="reward-star">
                <Sparkles size={24} />
              </span>
              <div>
                <small>A little something back</small>
                <strong>+$23.40 reward credit</strong>
              </div>
              <Check size={18} />
            </div>
            <span className="scene-caption">
              Discover local. Shop happy. Repeat.
            </span>
          </div>
        </section>
        <section id="how-it-works" className="market-benefits">
          {[
            {
              icon: ShoppingBag,
              title: "Shop somewhere good",
              text: "Pick a product or service from a local favorite.",
            },
            {
              icon: Sparkles,
              title: "Earn 30% in credit",
              text: "Every card-funded dollar gives a little back.",
            },
            {
              icon: Wallet,
              title: "Spend it around the corner",
              text: "Use credit at any participating demo merchant.",
            },
          ].map(({ icon: Icon, title, text }) => (
            <div key={title}>
              <span>
                <Icon size={20} />
              </span>
              <div>
                <h2>{title}</h2>
                <p>{text}</p>
              </div>
            </div>
          ))}
        </section>
        <section id="places" className="market-places">
          <div className="market-section-heading">
            <div>
              <p className="market-kicker">GO ON, MAKE IT A LOCAL DAY</p>
              <h2>Good places, right around you.</h2>
              <p>
                Fictional neighborhood businesses. Real possibilities for your
                next day out.
              </p>
            </div>
            <label className="market-search">
              <Search size={18} />
              <Input
                placeholder="Find a place or service"
                aria-label="Search merchants"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
          </div>
          <div className="category-bar" aria-label="Merchant categories">
            {categories.map(({ name, icon: Icon }) => (
              <Button
                key={name}
                aria-pressed={category === name}
                className={
                  category === name ? "category-pill active" : "category-pill"
                }
                onClick={() => setCategory(name)}
              >
                <Icon size={16} />
                {name}
              </Button>
            ))}
          </div>
          <div className="market-results">
            <span>{merchants.length} places to explore</span>
            <span>
              <MapPin size={13} /> Los Angeles, CA
            </span>
          </div>
          <div className="store-grid">
            {merchants.map((m) => {
              const index = mockMerchants.indexOf(m);
              const Icon =
                categories.find((c) => c.name === m.category)?.icon ??
                ShoppingBag;
              return (
                <Card key={m.id} className="store-card">
                  <Button
                    className="store-open"
                    onClick={() => openMerchant(m)}
                    aria-label={`Explore ${m.name}`}
                  >
                    <div
                      className={`store-art art-${m.category.split(" ")[0].toLowerCase()}`}
                    >
                      <span className="store-cashback">
                        <Sparkles size={12} />
                        30% back
                      </span>
                      <Icon className="store-illustration" strokeWidth={1} />
                      <span className="store-art-name">{m.name}</span>
                      <span className="store-open-arrow">
                        <ArrowUpRight size={18} />
                      </span>
                    </div>
                    <div className="store-info">
                      <div className="store-category">
                        {m.category}
                        <span>
                          ★ {(4.6 + (index % 4) / 10).toFixed(1)}{" "}
                          <small>({32 + index * 7})</small>
                        </span>
                      </div>
                      <h3>{m.name}</h3>
                      <p>{descriptions[m.category]}</p>
                      <div className="store-location">
                        <MapPin size={12} />
                        {neighborhoods[index % 5]}
                        <span>·</span>
                        {(0.3 + (index % 7) * 0.4).toFixed(1)} mi
                      </div>
                      <div className="store-offer">
                        <span>{m.items[0].name}</span>
                        <strong>{dollars(m.items[0].cents)}</strong>
                      </div>
                      <div className="store-earn">
                        Earn {dollars(Math.floor(m.items[0].cents * 0.3))} in
                        credit <ArrowRight size={13} />
                      </div>
                    </div>
                  </Button>
                </Card>
              );
            })}
          </div>
          {!merchants.length && (
            <p className="py-12 text-center">
              No places match your search. Try a different name or category.
            </p>
          )}
        </section>
        <footer className="market-footer">
          <Wordmark className="w-[125px]" />
          <p>More local. More to love.</p>
          <span>Prototype · Fictional merchants and reviews</span>
        </footer>
      </main>
      {accountOpen && (
        <AccountPanel
          account={account}
          onChange={changeAccount}
          onClose={() => {
            setAccountOpen(false);
            if (!account) setSelected(null);
          }}
          onReceipt={(p) => {
            setReceipt(p);
            setAccountOpen(false);
          }}
        />
      )}
      {!accountOpen && selected && account && (
        <PurchaseFlow
          key={account.id + "-" + selected.id}
          merchant={selected}
          account={account}
          onAccount={(next) => {
            if (localStorage.getItem(mockSessionKey) === next.id)
              changeAccount(next);
          }}
          onClose={() => setSelected(null)}
          onComplete={(p) => {
            setSelected(null);
            if (localStorage.getItem(mockSessionKey) === account.id)
              setReceipt(p);
          }}
        />
      )}
      {receipt && (
        <Receipt purchase={receipt} onClose={() => setReceipt(null)} />
      )}
    </div>
  );
}
