import { redirect } from "next/navigation";
// All customer purchases now share the marketplace checkout.
export default function Checkout() {
  redirect("/");
}
