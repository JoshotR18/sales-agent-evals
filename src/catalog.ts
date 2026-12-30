export interface Product {
  sku: string;
  name: string;
  /** The start of the name that is enough to recognize it, such as "Ridge 2". */
  shortName: string;
  category: string;
  priceCents: number;
  description: string;
}

export const CATEGORIES = [
  "tents",
  "sleeping bags",
  "sleeping pads",
  "cooking",
  "lighting",
  "water",
  "backpacks",
  "furniture",
] as const;

export const FLAT_SHIPPING_CENTS = 900;
export const FREE_SHIPPING_FROM_CENTS = 15000;

const row = (
  sku: string,
  shortName: string,
  restOfName: string,
  category: (typeof CATEGORIES)[number],
  priceCents: number,
  description: string,
): Product => ({
  sku,
  name: `${shortName} ${restOfName}`,
  shortName,
  category,
  priceCents,
  description,
});

/** Invented products for an invented store. */
export const PRODUCTS: readonly Product[] = [
  row("TNT-001", "Ridge 2", "Tent", "tents", 18900, "Three-season tent for 2 people, 2.1 kg."),
  row("TNT-002", "Ridge 4", "Tent", "tents", 27900, "Three-season tent for 4 people, 3.9 kg."),
  row("TNT-003", "Solo Trail", "Tent", "tents", 14950, "Light tent for 1 person, 1.2 kg."),
  row("BAG-001", "Frostline", "Sleeping Bag", "sleeping bags", 12900, "Comfortable down to -10 C."),
  row("BAG-002", "Summerlite", "Sleeping Bag", "sleeping bags", 5995, "Comfortable down to 10 C."),
  row(
    "PAD-001",
    "CloudRest",
    "Sleeping Pad",
    "sleeping pads",
    7450,
    "Inflatable, 8 cm thick, 520 g.",
  ),
  row("STV-001", "Ember", "Pocket Stove", "cooking", 4499, "Single gas burner, 90 g."),
  row("STV-002", "Twinflame", "Camp Stove", "cooking", 9800, "Two gas burners with wind shields."),
  row("FUL-001", "Gas Canister", "230 g", "cooking", 725, "Screw-on fuel for both stoves."),
  row("COK-001", "Trail Cook", "Set", "cooking", 3990, "Pot, pan and two cups in aluminum."),
  row("LMP-001", "Beacon", "Headlamp", "lighting", 2750, "300 lumens, USB-C charging."),
  row("LMP-002", "Glow", "Lantern", "lighting", 3400, "Dimmable lantern, 40 hours on low."),
  row("WTR-001", "ClearFlow", "Water Filter", "water", 3875, "Squeeze filter, 1000 liters."),
  row("BPK-001", "Summit 50", "Backpack", "backpacks", 16400, "50 liters, adjustable back."),
  row("CHR-001", "Basecamp", "Chair", "furniture", 4900, "Folding chair, holds 120 kg."),
];

export const INITIAL_STOCK: Readonly<Record<string, number>> = {
  "TNT-001": 4,
  "TNT-002": 0,
  "TNT-003": 2,
  "BAG-001": 6,
  "BAG-002": 12,
  "PAD-001": 3,
  "STV-001": 8,
  "STV-002": 1,
  "FUL-001": 40,
  "COK-001": 5,
  "LMP-001": 15,
  "LMP-002": 0,
  "WTR-001": 7,
  "BPK-001": 2,
  "CHR-001": 9,
};
