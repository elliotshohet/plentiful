import type { Metadata } from "next";
import Link from "next/link";
import {
  MapPin,
  ShoppingBag,
  Sparkles,
  Wallet,
  ArrowRight,
} from "lucide-react";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
export const metadata: Metadata = {
  title: "About · Plentiful",
  description:
    "Shop local, earn reward credit, and discover more of your Los Angeles neighborhood with Plentiful.",
};
export default function About() {
  return (
    <>
      <p className="market-kicker">ABOUT PLENTIFUL</p>
      <h1 className="mt-4 max-w-3xl text-4xl font-semibold leading-tight tracking-tight sm:text-5xl">
        Good for your neighborhood.
        <br />
        <span className="text-accent">Rewarding for you.</span>
      </h1>
      <p className="mt-6 max-w-2xl text-lg leading-relaxed text-muted">
        Plentiful connects everyday purchases with the places that make a
        neighborhood feel like home. Find a coffee shop, try your next class, or
        discover a new favorite—and let each visit give a little back.
      </p>
      <div className="my-10 grid gap-4 md:grid-cols-3">
        {[
          {
            icon: ShoppingBag,
            title: "Choose somewhere local",
            text: "Explore products and services from participating independent stores in Los Angeles.",
          },
          {
            icon: Sparkles,
            title: "Earn 30% in reward credit",
            text: "The part you pay by card earns 30% back in credit, rounded down to the cent.",
          },
          {
            icon: Wallet,
            title: "Use it on your next visit",
            text: "Apply your credit at any participating store. Amounts paid with credit do not earn more rewards.",
          },
        ].map(({ icon: Icon, title, text }) => (
          <Card key={title} className="border border-edge bg-surface p-6">
            <Icon size={24} className="mb-5 text-accent" aria-hidden="true" />
            <h2 className="text-lg font-semibold">{title}</h2>
            <p className="mt-3 text-sm leading-relaxed text-muted">{text}</p>
          </Card>
        ))}
      </div>
      <section className="rounded-2xl bg-tint p-6 sm:p-8">
        <MapPin className="mb-4 text-accent" size={24} aria-hidden="true" />
        <h2 className="text-2xl font-semibold">Start around the corner.</h2>
        <p className="my-4 max-w-2xl leading-relaxed text-muted">
          From Silver Lake and Los Feliz to Highland Park and beyond, explore
          ten neighborhood favorites across food, beauty, wellness, fitness, and
          creative experiences.
        </p>
        <Button asChild className="market-primary">
          <Link href="/#places">
            Find your next favorite <ArrowRight size={17} />
          </Link>
        </Button>
      </section>
    </>
  );
}
