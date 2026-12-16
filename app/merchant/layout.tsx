import type { Metadata } from "next";
export const metadata: Metadata = { title: "Merchant · Plentiful" };
export default function RouteLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
