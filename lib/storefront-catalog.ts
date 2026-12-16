import { mockMerchants } from "./mock-catalog";
// Curated discovery only. Keep the complete payment catalog for historical bills.
export const storefrontDetails: Record<
  string,
  {
    neighborhood: string;
    address: string;
    description: string;
    note: string;
    image?: string;
  }
> = {
  "merchant-17": {
    neighborhood: "Los Feliz",
    address: "1864 Hillhurst Avenue",
    description:
      "Small-batch espresso, slow mornings, and beans worth taking home.",
    note: "Coffee & fresh pastries",
  },
  "merchant-1": {
    neighborhood: "Silver Lake",
    address: "2920 Rowena Avenue",
    description:
      "Lived-in color and thoughtful cuts in a sun-filled neighborhood salon.",
    note: "Cuts, color & treatments",
  },
  "merchant-18": {
    neighborhood: "Echo Park",
    address: "1448 Echo Park Avenue",
    description:
      "Naturally leavened loaves, flaky pastries, and something sweet for later.",
    note: "Baked fresh each morning",
  },
  "merchant-5": {
    neighborhood: "Highland Park",
    address: "5036 York Boulevard",
    description:
      "Unhurried massage and restorative treatments for a little reset.",
    note: "Massage & body care",
  },
  "merchant-9": {
    neighborhood: "Silver Lake",
    address: "2715 Sunset Boulevard",
    description:
      "Small-group reformer classes with attentive, encouraging instructors.",
    note: "Movement for every level",
  },
  "merchant-2": {
    neighborhood: "Koreatown",
    address: "3428 West 6th Street",
    description:
      "Considered nail care, expressive color, and a moment to yourself.",
    note: "Manicures & nail care",
  },
  "merchant-13": {
    neighborhood: "Frogtown",
    address: "2826 Newell Street",
    description:
      "Get your hands into clay with intimate workshops and handmade ceramics.",
    note: "Workshops & handmade goods",
  },
  "merchant-10": {
    neighborhood: "Los Feliz",
    address: "1946 Hillhurst Avenue",
    description:
      "A welcoming space for slower flows, deep stretches, and fresh starts.",
    note: "Yoga & mindful movement",
  },
  "merchant-19": {
    neighborhood: "Atwater Village",
    address: "3168 Glendale Boulevard",
    description:
      "Seasonal sandwiches, good pantry staples, and lunch with a friend.",
    note: "Lunch & neighborhood provisions",
  },
  "merchant-15": {
    neighborhood: "Highland Park",
    address: "5524 North Figueroa Street",
    description:
      "Seasonal stems and hands-on flower arranging around a shared table.",
    note: "Flowers & creative workshops",
  },
};
export const storefrontMerchants = Object.keys(storefrontDetails).map((id) =>
  mockMerchants.find((m) => m.id === id)!,
);
