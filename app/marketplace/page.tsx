"use client";
import { WorkspaceGate } from "@/components/ui/workspace-gate";

import { SiteHeader } from "@/components/ui/site-header";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  ArrowRight,
  ArrowDown,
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
import {
  storefrontDetails,
  storefrontMerchants,
} from "@/lib/storefront-catalog";
import { AccountPanel } from "@/components/marketplace/account-panel";
import { PurchaseFlow, Receipt } from "@/components/marketplace/purchase-flow";
import { accountBalance, mockSessionKey, type Purchase } from "@/lib/contracts";
import { loadIntent } from "@/lib/checkout-intent";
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
type Merchant = (typeof mockMerchants)[number];
function MarketplaceContent() {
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
      const pending = loadIntent();
      if (pending?.customerId === account.id)
        setSelected(
          mockMerchants.find((m) => m.id === pending.merchantId) ?? null,
        );
    } catch {}
  }, [account?.id]);
  const merchants = storefrontMerchants.filter(
    (m) =>
      (category === "All places" || category === m.category) &&
      [m.name, ...m.items.map((i) => i.name)]
        .join(" ")
        .toLowerCase()
        .includes(query.toLowerCase()),
  );
  function openMerchant(merchant: Merchant) {
    setSelected(merchant);
  }
  return (
    <div className="new-market">
      <SiteHeader>
        {account && (
          <div className="flex items-center gap-2">
            <Button
              className="wallet-button"
              onClick={() => router.push("/account")}
            >
              <Wallet size={17} />
              <span>
                {account.avatar + " " + account.name.split(" ")[0] + " · "}
                {dollars(balance)}
              </span>
            </Button>
          </div>
        )}
      </SiteHeader>
      <main id="main-content" tabIndex={-1} className="market-main">
        {accountError && (
          <p role="alert" className="my-4 text-danger">
            {accountError}
            <Button onClick={() => void refresh()}>Retry account load</Button>
          </p>
        )}
        <section className="market-hero product-hero">
          <div className="hero-copy">
            <span className="neighborhood-label">
              <MapPin size={15} /> Your neighborhood, more rewarding
            </span>
            <h1>
              Shop local.
              <br />
              <em>Get 30% back.</em>
            </h1>
            <p>
              Find your next coffee, haircut, or favorite class in Los Angeles.
              Pay by card, earn reward credit, and spend it at any participating
              store.
            </p>
            <div className="hero-actions">
              <Button asChild className="market-primary">
                <a href="#places">
                  Explore local stores <ArrowRight size={18} />
                </a>
              </Button>
              <Button asChild className="hero-secondary">
                <a href="#how-it-works">
                  How rewards work <ArrowUpRight size={17} />
                </a>
              </Button>
            </div>
            <p className="hero-terms">
              30% back on the card-funded amount. Credit used at checkout
              doesn’t earn additional rewards.
            </p>
          </div>
          <div
            className="rewards-story"
            aria-label="Example: a $78 card payment earns $23.40 to use at another store"
          >
            <div className="rewards-story-heading">
              <span>One neighborhood. Rewards that go further.</span>
              <span className="story-example">Example</span>
            </div>
            <div className="story-purchase">
              <span className="story-icon">
                <Scissors size={23} />
              </span>
              <div>
                <strong>Juniper Hair Co.</strong>
                <p>A fresh cut, a little something back.</p>
              </div>
              <strong>$78.00</strong>
            </div>
            <div className="story-earned">
              <div>
                <Sparkles size={20} />
                <span>You earn in reward credit</span>
              </div>
              <strong>+$23.40</strong>
            </div>
            <div className="story-connector">
              <span />
              <ArrowDown size={18} />
              <span />
            </div>
            <div className="story-next">
              <span className="story-icon">
                <Coffee size={23} />
              </span>
              <div>
                <small>YOUR NEXT LOCAL FAVORITE</small>
                <strong>Daybreak Coffee</strong>
                <p>Use your credit for an $18 coffee tasting.</p>
              </div>
              <Check size={20} />
            </div>
            <div className="story-footer">
              <Wallet size={16} />
              <span>Earn here. Spend around the corner.</span>
            </div>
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
              text: "Use your credit across participating local stores.",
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
                Ten neighborhood favorites, from your morning coffee to your
                next creative afternoon.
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
              const details = storefrontDetails[m.id];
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
                      {details.image ? (
                        <img
                          src={details.image}
                          alt={m.name + " in " + details.neighborhood}
                          width={640}
                          height={420}
                          className="store-photo"
                          loading="lazy"
                        />
                      ) : (
                        <>
                          <Icon
                            className="store-illustration"
                            strokeWidth={1}
                          />
                          <span className="store-art-name">{m.name}</span>
                        </>
                      )}
                      <span className="store-open-arrow">
                        <ArrowUpRight size={18} />
                      </span>
                    </div>
                    <div className="store-info">
                      <div className="store-category">{m.category}</div>
                      <h3>{m.name}</h3>
                      <p>{details.description}</p>
                      <div className="store-location">
                        <MapPin size={12} />
                        {details.neighborhood}
                      </div>
                      <p className="store-address">{details.address}</p>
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
          <span>© Plentiful Technologies · Los Angeles</span>
        </footer>
      </main>
      {accountOpen && (
        <AccountPanel
          account={account}
          onChange={(next) => {
            void changeAccount(next);
            if (next) setAccountOpen(false);
          }}
          onClose={() => {
            setAccountOpen(false);
          }}
          onReceipt={(p) => {
            setReceipt(p);
            setAccountOpen(false);
          }}
        />
      )}
      {selected && (
        <PurchaseFlow
          key={selected.id}
          hidden={accountOpen}
          onSignIn={() => setAccountOpen(true)}
          merchant={selected}
          account={account}
          onAccount={(next) => {
            if (localStorage.getItem(mockSessionKey) === next.id)
              changeAccount(next);
          }}
          onClose={() => setSelected(null)}
          onComplete={(p) => {
            setSelected(null);
            if (account && localStorage.getItem(mockSessionKey) === account.id)
              router.push("/orders/" + p.id);
          }}
        />
      )}
      {receipt && (
        <Receipt purchase={receipt} onClose={() => setReceipt(null)} />
      )}
    </div>
  );
}

export default function Marketplace() {
  return (
    <WorkspaceGate role="customer" allowGuest>
      <MarketplaceContent />
    </WorkspaceGate>
  );
}
