import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Plentiful — Your neighborhood, more rewarding.",
  description:
    "Plentiful marketplace prototype. Pay local businesses, use reward credit, and earn 30% back on card-funded payments.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light">
      <body>{children}</body>
    </html>
  );
}
