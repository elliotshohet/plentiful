export type DemoRole = "customer" | "merchant" | "admin";
export function roleHome(role: DemoRole) {
  return role === "admin" ? "/admin" : role === "merchant" ? "/merchant" : "/";
}
