import type { Metadata } from "next";
export const metadata: Metadata = { title: "Marketplace · Plentiful" };
export default function RouteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
