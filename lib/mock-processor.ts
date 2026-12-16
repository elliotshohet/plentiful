export type DemoScenario =
  "approved" | "declined" | "delayed" | "lost-response";
export async function mockDecision(cardCents: number, scenario: DemoScenario) {
  if (scenario === "delayed")
    await new Promise((resolve) => setTimeout(resolve, 1500));
  return cardCents === 0 || scenario !== "declined" ? "approved" : "declined";
}
