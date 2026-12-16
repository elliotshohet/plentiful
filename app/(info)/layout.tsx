import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { SiteHeader } from "@/components/ui/site-header";
import { Button } from "@/components/ui/button";
export default function InformationLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-canvas">
      <SiteHeader />
      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-5xl px-4 py-10 sm:px-8 sm:py-16"
      >
        {children}
        <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-edge pt-6 text-sm text-muted">
          <p>Your neighborhood, more rewarding.</p>
          <Button asChild>
            <Link href="/">
              Explore local stores <ArrowUpRight size={16} />
            </Link>
          </Button>
        </footer>
      </main>
    </div>
  );
}
