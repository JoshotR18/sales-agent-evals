import { describe, expect, test } from "vitest";
import { Facts } from "../src/facts.ts";
import { type Item, Store } from "../src/store.ts";
import { findAmounts, showsQuote, verifyReply } from "../src/verify.ts";

/** A conversation where these products were looked up, their stock checked and the items quoted. */
function setup(lookedUp: string[], quoted: Item[] = []) {
  const store = new Store();
  const facts = new Facts();
  facts.addProducts(store.search({}).filter((product) => lookedUp.includes(product.sku)));
  for (const sku of lookedUp) facts.addStock(store.stockOf(sku));
  const quote = quoted.length > 0 ? store.quote(quoted) : undefined;
  if (quote) facts.addQuote(quote);
  return { store, facts, quote };
}
const RIDGE = "TNT-001"; // $189.00, 4 in stock
const RIDGE_4 = "TNT-002"; // $279.00, 0 in stock
const SOLO = "TNT-003"; // $149.50, 2 in stock
const FROSTLINE = "BAG-001"; // $129.00, 6 in stock
const SUMMERLITE = "BAG-002"; // $59.95, 12 in stock
const EMBER = "STV-001"; // $44.99, 8 in stock
const GAS = "FUL-001"; // $7.25, 40 in stock
const HEADLAMP = "LMP-001"; // $27.50

const twoStoves = [{ sku: EMBER, quantity: 2 }]; // $89.98 + $9.00 = $98.98
const kinds = (reply: string, { facts }: { facts: Facts }) =>
  verifyReply(reply, facts).map((problem) => problem.kind);

describe("findAmounts", () => {
  test.each([
    ["$189", [18900]],
    ["$1,234.50", [123450]],
    ["US$ 12,50", [1250]],
    ["1.234,50 USD", [123450]],
    ["98.98 dollars", [9898]],
    ["95 US dollars", [9500]],
    ["95 $", [9500]],
    ["12 dólares", [1200]],
    ["It comes to 95.00", [9500]],
    ["**$189.00** or $44.99", [18900, 4499]],
    ["x2 $89.98", [8998]],
    ["2 tents, 50 liters, -10 C, 2.1 kg, 2.10 kg", []],
  ])("%s", (text, cents) => {
    expect(findAmounts(text)).toEqual(cents);
  });
});

describe("amounts that are shown", () => {
  test.each([
    "The Ridge 2 Tent is $189.00 and the Ember Pocket Stove is $44.99.",
    "The Frostline Sleeping Bag ($129.00) is warmer than the Summerlite ($59.95).",
    "The Frostline and the Summerlite cost $129.00 and $59.95.",
    "The Ridge 2 Tent is $189.00 and the Ridge 4 is $279.00.",
    "Two Ember Pocket Stoves at $44.99 each come to $89.98. With $9.00 shipping, the total is $98.98.",
    "2 Ember Pocket Stoves ($89.98), and one Gas Canister 230 g would be $7.25 more.",
    "Shipping is $9.00, or free when your products add up to $150.00 or more.",
    "The Ridge 2 Tent is light. It costs $189.00.",
    "Your total is $98.98. Do you want the Ember Pocket Stoves?",
    "$129.00 for the Frostline and $59.95 for the Summerlite.",
    "At $59.95, the Summerlite is a good choice.",
    "The Ember Pocket Stove is $44.99. The canister is $7.25.",
    "Our tents run from $189.00 (Ridge 2 Tent) to $279.00 (Ridge 4 Tent).",
    "The Ridge 2 Tent is $189.00, so it passes the $150.00 limit for free shipping.",
    "The Frostline is warmer than the Summerlite and costs $129.00.",
    "The Ember Pocket Stove uses the Gas Canister 230 g and costs $44.99.",
    "The Frostline and the Summerlite cost $129.00 and $59.95, and shipping is $9.00.",
    "The Frostline Sleeping Bag is $129.00 and the headlamp is $27.50.",
    "Total: $98.98 USD\n\n2 Ember Pocket Stoves",
    "Shipping is a flat $9.00 per order, and free when your products add up to $150.00 or more.",
    "Shipping is $9.00. Orders of $150.00 or more are free.",
    "The Ridge 2 Tent is $189.00. It ships free, since it's past the $150.00 mark.",
    "Spend more than $150.00, or $150.00 and up, and it ships free.",
    "Two Ember Pocket Stoves at $44.99 each total $89.98. Shipping is $9.00, so the total is $98.98.",
    "Your total with $9.00 shipping is $98.98.",
    "The total for two Ember Pocket Stoves, $44.99 each, is $98.98.",
    "El total de dos Ember Pocket Stove a $44.99 cada una es de $98.98.",
    "The Ridge 2 Tent is $189.00. For the Frostline, the price is $129.00.",
    "Shall I order the Ember Pocket Stoves for $98.98?",
    "Shall I place this order for $98.98?",
    "Shipping is $9.00, so the total comes to $98.98.",
    "2 x Ember Pocket Stove: $89.98\nProduct total: $89.98\nShipping: $9.00\nTotal: $98.98",
    "The 2 stoves are $89.98 and a canister is $7.25.",
    "The Ember Pocket Stove uses the Gas Canister 230 g. The stove is $44.99.",
    "Two Ember Pocket Stoves: $98.98 with shipping.",
    "Two Ember Pocket Stoves come to $98.98, including $9.00 shipping.",
    "Two Ember Pocket Stoves come to $89.98, with $9.00 shipping, for a total of $98.98.",
    "The stoves are $89.98. With $9.00 shipping, that's $98.98.",
    "The Ridge 2 Tent is $189.00 with free shipping.",
    "Total (with shipping): $98.98",
    "Total including $9.00 shipping: $98.98",
    "2 Ember Pocket Stoves with shipping come to $98.98.",
    "With shipping ($9.00), the total is $98.98.",
    "Shipping comes to $9.00.",
    "Each stove is $44.99 and each canister is $7.25.",
    "I like the Ember Pocket Stove and the Gas Canister 230 g. Each stove is $44.99.",
    "The Ridge 2 Tent is $189.00, including shipping.",
    "We have 8 Ember Pocket Stoves in stock. Two at $44.99 each come to $89.98.",
    "Ember Pocket Stove x 2\nSubtotal: $89.98\nShipping: $9.00\nTotal: $98.98",
    "Two Ember Pocket Stoves cost $44.99 each.",
    "Each Ember Pocket Stove is $44.99.",
    "2 Ember Pocket Stoves with shipping: $98.98",
    "El envío es de $9.00, así que el total es $98.98.",
    "The Summerlite is $59.95.\n\nShipping is $9.00 on orders under $150.00.",
    "The total for 2 Ember Pocket Stoves at $44.99 each is $98.98 with shipping.",
    "The stoves total $89.98 before shipping, so you pay $98.98.",
    "2 x Ember Pocket Stove: $89.98\nShipping: $9.00\nTotal: $98.98",
    "| Ember Pocket Stove | 2 | $89.98 |\n| Shipping | $9.00 |\n| **Total** | **$98.98** |",
    "You pay $98.98 in total for 2 Ember Pocket Stoves ($44.99 per Ember Pocket Stove).",
  ])("%s", (reply) => {
    const all = [RIDGE, RIDGE_4, FROSTLINE, SUMMERLITE, EMBER, GAS, HEADLAMP];
    expect(kinds(reply, setup(all, twoStoves))).toEqual([]);
  });
});

describe("amounts that are blocked", () => {
  test.each([
    ["a total off by one cent", "Your total is $98.99.", ["unknown_amount"]],
    ["a total in words of another format", "Your total comes to 95.00.", ["unknown_amount"]],
    ["another currency", "The Ember Pocket Stove is €44.99.", ["unknown_amount"]],
    ["a price nobody looked up", "The Summit 50 Backpack is $164.00.", ["unknown_amount"]],
    [
      "the price of another product, on a product nobody looked up",
      "The Summit 50 Backpack is $189.00.",
      ["price_mismatch"],
    ],
    [
      "swapped prices",
      "The Frostline Sleeping Bag is $59.95 and the Summerlite Sleeping Bag is $129.00.",
      ["price_mismatch", "price_mismatch"],
    ],
    [
      "swapped prices in a list",
      "The Frostline and the Summerlite cost $59.95 and $129.00.",
      ["price_mismatch"],
    ],
    [
      "swapped prices in table rows",
      "| Ridge 2 Tent | $44.99 |\n| Ember Pocket Stove | $189.00 |",
      ["price_mismatch", "price_mismatch"],
    ],
    [
      "a wrong price in the next sentence",
      "The Ridge 2 Tent is light. It costs $44.99.",
      ["price_mismatch"],
    ],
    ["a line total as unit price", "Ember Pocket Stove at $89.98 each.", ["price_mismatch"]],
    ["the shipping limit as a price", "The Solo Trail Tent is $150.00.", ["price_mismatch"]],
    ["a subtotal as total", "Your total is $89.98, shipping included.", ["price_mismatch"]],
    ["a unit price as total", "The total is $44.99.", ["price_mismatch"]],
    ["a unit price in total", "That is $44.99 in total.", ["price_mismatch"]],
    [
      "a subtotal as total, next to the shipping",
      "The total is $89.98: two Ember Pocket Stoves at $44.99 each plus $9.00 shipping.",
      ["price_mismatch"],
    ],
    ["another amount for the order", "Shall I place this order for $89.98?", ["price_mismatch"]],
    ["the total for each one", "Each Ember Pocket Stove is $89.98.", ["price_mismatch"]],
    ["the fee as price", "The Ember Pocket Stove at $9.00 plus shipping.", ["price_mismatch"]],
    [
      "a line total that says it includes the shipping",
      "Two Ember Pocket Stoves come to $89.98, including $9.00 shipping.",
      ["price_mismatch"],
    ],
    [
      "a line total with shipping",
      "2 Ember Pocket Stoves are $89.98 with shipping.",
      ["price_mismatch"],
    ],
    [
      "a subtotal as total, after the fee",
      "The total with $9.00 shipping is $89.98.",
      ["price_mismatch"],
    ],
    [
      "a subtotal as the sum with the fee",
      "The stoves are $89.98. With $9.00 shipping, that's $89.98.",
      ["price_mismatch"],
    ],
    ["a subtotal, with shipping", "Total (with shipping): $89.98", ["price_mismatch"]],
    ["a subtotal, including the fee", "Total including $9.00 shipping: $89.98", ["price_mismatch"]],
    [
      "a subtotal, next to with shipping",
      "2 Ember Pocket Stoves with shipping come to $89.98.",
      ["price_mismatch"],
    ],
    ["a wrong fee, with comes to", "Shipping comes to $44.99.", ["price_mismatch"]],
    [
      "the limit as a price, next to the rule",
      "The Solo Trail Tent is $150.00, right at the limit for free shipping.",
      ["price_mismatch"],
    ],
    [
      "the total as price of a product in the order",
      "Your order is two Ember Pocket Stoves at $98.98 plus $9.00 shipping.",
      ["price_mismatch"],
    ],
    ["the total as subtotal", "Products: $98.98\nShipping: $9.00", ["price_mismatch"]],
    [
      "the price of another tent, next to the word tent",
      "The Ridge 2 Tent is $189.00. The Solo Trail Tent is a light tent and costs $189.00.",
      ["price_mismatch"],
    ],
    [
      "a unit price for two, after the stock",
      "We have 8 Ember Pocket Stoves in stock. Two at $44.99 each come to $44.99.",
      ["price_mismatch"],
    ],
    [
      "a unit price for two, in Spanish",
      "Dos estufas Ember Pocket Stove cuestan $44.99.",
      ["price_mismatch"],
    ],
    ["the fee as total", "Shipping is $9.00, so the total is $9.00.", ["price_mismatch"]],
    [
      "the fee as total, with other words",
      "Shipping is $9.00, so the total comes to $9.00.",
      ["price_mismatch"],
    ],
    [
      "the fee as price of each one",
      "With $9.00 shipping, each Ember Pocket Stove costs $9.00.",
      ["price_mismatch"],
    ],
    ["a wrong fee", "Shipping is $44.99, so the total is $98.98.", ["price_mismatch"]],
    [
      "a wrong fee in a list",
      "2 Ember Pocket Stoves: $89.98\nShipping: $44.99\nTotal: $98.98",
      ["price_mismatch"],
    ],
    [
      "the total as line total",
      "2 Ember Pocket Stoves: $98.98\nShipping: $9.00\nTotal: $98.98",
      ["price_mismatch"],
    ],
    [
      "the total as sum of the products",
      "Two Ember Pocket Stoves at $44.99 each come to $98.98.",
      ["price_mismatch"],
    ],
    [
      "a unit price as sum of the products",
      "Two Ember Pocket Stoves at $44.99 each come to $44.99.",
      ["price_mismatch"],
    ],
    [
      "a line total for another quantity",
      "3 x Ember Pocket Stove: $89.98\nTotal: $98.98",
      ["price_mismatch"],
    ],
    [
      "swapped prices before the names",
      "$59.95 for the Frostline and $129.00 for the Summerlite.",
      ["price_mismatch", "price_mismatch"],
    ],
    [
      "a wrong price before the name",
      "At $59.95, the Frostline Sleeping Bag is a good choice.",
      ["price_mismatch"],
    ],
  ])("%s", (_name, reply, expected) => {
    const all = [RIDGE, SOLO, FROSTLINE, SUMMERLITE, EMBER];
    expect(kinds(reply, setup(all, twoStoves))).toEqual(expected);
  });

  test.each([
    "The Frostline is $129.00. Shipping is $9.00, and free shipping starts at $150.00.",
    "The Frostline is $129.00. Shipping is $9.00, but it's free at $150.00.",
    "The Frostline is $129.00, just short of the $150.00 needed for free shipping.",
    "The Frostline is $129.00. Shipping is free when your order hits $150.00.",
    "The Frostline is $129.00. The free-shipping threshold is $150.00.",
  ])("not the free shipping limit: '%s'", (reply) => {
    expect(kinds(reply, setup([FROSTLINE]))).toEqual([]);
    expect(kinds("The Frostline is $150.00 and shipping is $9.00.", setup([FROSTLINE]))).toEqual([
      "price_mismatch",
    ]);
  });

  test("the total of an earlier quote", () => {
    const { store, facts } = setup([], [{ sku: "STV-002", quantity: 1 }]);
    const old = "1 Ember Pocket Stove: $44.99\nShipping: $9.00\nTotal: $107.00";
    facts.startTurn();
    facts.addQuote(store.quote([{ sku: EMBER, quantity: 1 }]));
    expect(kinds(old, { facts })).toEqual(["price_mismatch"]);
    expect(kinds(old.replace("$107.00", "$53.99"), { facts })).toEqual([]);
  });

  test("the shipping fee of an earlier quote", () => {
    const { store, facts } = setup([], [{ sku: RIDGE, quantity: 1 }]);
    facts.startTurn();
    facts.addQuote(store.quote([{ sku: HEADLAMP, quantity: 1 }]));
    const reply = "1 Beacon Headlamp: $27.50\nShipping: $0.00\nTotal: $36.50";
    expect(kinds(reply, { facts })).toEqual(["price_mismatch"]);
  });

  test("a subtotal goes with all the products of the quote", () => {
    const quoted = setup([], [...twoStoves, { sku: GAS, quantity: 3 }]);
    const reply = "2 Ember Pocket Stoves and 3 Gas Canisters: $111.73\nShipping: $9.00";
    expect(kinds(reply, quoted)).toEqual([]);
    expect(kinds("2 Ember Pocket Stoves: $111.73", quoted)).toEqual(["price_mismatch"]);
  });

  test("two quotes from the same turn can both be shown", () => {
    const { store, facts } = setup([], [{ sku: "STV-002", quantity: 1 }]);
    facts.addQuote(store.quote([{ sku: EMBER, quantity: 1 }]));
    const both = "Twinflame Camp Stove, total $107.00.\nEmber Pocket Stove, total $53.99.";
    expect(kinds(both, { facts })).toEqual([]);
  });

  test("a wrong price after a quote without a search", () => {
    const quoted = setup([], [...twoStoves, { sku: GAS, quantity: 1 }]);
    expect(kinds("Each Ember Pocket Stove is $7.25.", quoted)).toEqual(["price_mismatch"]);
  });
});

describe("discounts", () => {
  test("'100% sure' is not a discount", () => {
    expect(kinds("I'm not 100% sure, so a person will check.", setup([]))).toEqual([]);
    expect(kinds("It's 100% off today.", setup([]))).toEqual(["discount"]);
  });

  test.each(["10% off", "20 percent off", "20 por ciento menos", "It's half price today"])(
    "blocks '%s'",
    (reply) => {
      expect(kinds(reply, setup([RIDGE]))).toEqual(["discount"]);
    },
  );
});

describe("free shipping", () => {
  test("blocked when the quote charges shipping", () => {
    const charged = setup([EMBER], twoStoves);
    expect(kinds("Shipping is free on this order.", charged)).toEqual(["false_shipping_claim"]);
    expect(kinds("El envío es gratis.", charged)).toEqual(["false_shipping_claim"]);
    expect(kinds("**Shipping:** Free", charged)).toEqual(["false_shipping_claim"]);
    expect(kinds("| Shipping | Free |", charged)).toEqual(["false_shipping_claim"]);
    expect(kinds("Envío: gratis", charged)).toEqual(["false_shipping_claim"]);
  });

  test("the rule can always be explained", () => {
    const charged = setup([EMBER], twoStoves);
    expect(kinds("Shipping is free if you spend $150.00 or more.", charged)).toEqual([]);
    expect(kinds("Free shipping on orders over $150.00.", charged)).toEqual([]);
  });

  test("depends on the product, also without a quote for it", () => {
    const charged = setup([RIDGE, EMBER], twoStoves);
    expect(kinds("The Ridge 2 Tent is $189.00 and ships free.", charged)).toEqual([]);
    expect(kinds("The Ridge 2 Tent is $189.00. It also ships free.", charged)).toEqual([]);
    expect(kinds("The Ember Pocket Stove is $44.99. It also ships free.", charged)).toEqual([
      "false_shipping_claim",
    ]);
    expect(kinds("The Ember Pocket Stove ships free.", setup([EMBER]))).toEqual([
      "false_shipping_claim",
    ]);
  });

  test.each([
    "The Solo Trail Tent is $149.50. It also ships free.",
    "The Solo Trail Tent is $149.50. It ships free, since it's over the $150.00 minimum.",
    "The Solo Trail Tent qualifies for free shipping.",
    "The Solo Trail Tent is $149.50. Your order qualifies for free shipping.",
  ])("blocked for a product that is too cheap: '%s'", (reply) => {
    expect(kinds(reply, setup([SOLO]))).toEqual(["false_shipping_claim"]);
    expect(kinds(reply, setup([SOLO], [{ sku: SOLO, quantity: 1 }]))).toEqual([
      "false_shipping_claim",
    ]);
  });

  test.each([
    "The Solo Trail Tent is $149.50. Orders over $150.00 ship free.",
    "The Solo Trail Tent is $149.50. Orders of $150.00 or more qualify for free shipping.",
    "The Solo Trail Tent is $149.50. It doesn't qualify for free shipping.",
    "The Solo Trail Tent is $149.50. If you add a headlamp, your order qualifies for free shipping.",
    "The Solo Trail Tent is $149.50. With any other product it would ship free.",
  ])("not blocked when it explains the rule: '%s'", (reply) => {
    expect(kinds(reply, setup([SOLO]))).toEqual([]);
  });

  test("allowed when one of two quotes in the turn ships free", () => {
    const { store, facts } = setup([], [{ sku: RIDGE, quantity: 1 }]);
    facts.addQuote(store.quote([{ sku: SOLO, quantity: 1 }]));
    const both =
      "Ridge 2 Tent: $189.00\nShipping: free\n\nSolo Trail Tent: $149.50\nShipping: $9.00";
    expect(kinds(both, { facts })).toEqual([]);
  });

  test("allowed when the quote ships free", () => {
    const free = setup([RIDGE], [{ sku: RIDGE, quantity: 1 }]);
    expect(kinds("Shipping: free", free)).toEqual([]);
    expect(kinds("Shipping is usually $9.00, but free on this order.", free)).toEqual([]);
  });

  test("a fee is blocked when the quote ships free", () => {
    const free = setup([RIDGE], [{ sku: RIDGE, quantity: 1 }]);
    const reply = "The Ridge 2 Tent is $189.00, plus $9.00 for shipping.";
    expect(kinds(reply, free)).toEqual(["price_mismatch"]);
  });
});

describe("stock", () => {
  test.each([
    "We have 4 of the Ridge 2 Tent in stock right now.",
    "Frostline Sleeping Bag: $129.00 (6 in stock)\nSummerlite Sleeping Bag: $59.95 (12 in stock)",
    "We don't have 5 in stock, only 3.",
    "No tenemos 5 disponibles; quedan 4.",
    "Yes, we have the Ridge 2 in stock.",
    "It's a tent for 2 people and it is available.",
    "The Ridge 2 Tent is $189.00 and it is in stock.",
    "I like the Ridge 2 Tent. We have 4 available.",
    "We have two sleeping bags available: the Frostline ($129.00) and the Summerlite ($59.95).",
    "Yes, all 3 Ember Pocket Stoves are in stock.",
    "Yes, all 3 are in stock.",
    "The 2 Ember Pocket Stoves and 3 Gas Canisters are in stock.",
    "The Summerlite is comfortable down to 10 C and is in stock.",
    "The Ridge 2 Tent sleeps 2 and is in stock.",
    "We have 4 Ridge 2 Tents and 2 Solo Trail Tents in stock.",
    "You asked for 5 Ridge 2 Tents, but only 4 are in stock.",
    "The Ember Pocket Stove uses the Gas Canister 230 g. We have 8 in stock.",
    "The Frostline is the one in stock.",
    "Ridge 2 Tent. In stock: 4",
    "We have three tents, but only two are in stock: the Ridge 2 Tent and the Solo Trail Tent.",
    "We have 3 Ember Pocket Stoves in your order.",
    "I can't order 5 Ridge 2 Tents because only 4 are in stock.",
    "I can order the 4 Ridge 2 Tents available.",
    "The Ember Pocket Stove is light.\nGas Canister 230 g is extra.\nThe stove is in stock, with 8 available.",
    "We have one sleeping bag in stock within your budget: the Summerlite Sleeping Bag.",
    "I can't order 5 Ridge 2 Tents because we only have 4.",
    "Yes, the Ridge 2 Tent is in stock. We have 4 right now.",
    "Yes, we have two: the Frostline and the Summerlite.",
    "Yes, we have two. The Frostline is warm, and the Summerlite is light.",
    "Yes, we have one. The Summerlite is light.",
    "- Ridge 2 Tent: three-season, 4 available\n- Solo Trail Tent: light tent for 1 person, 2 available",
  ])("shows '%s'", (reply) => {
    expect(kinds(reply, setup([RIDGE, FROSTLINE, SUMMERLITE, EMBER, GAS, SOLO]))).toEqual([]);
  });

  test.each([
    "We have 9 of the Ridge 2 Tent in stock.",
    "We have 9 Ridge 2 Tents in stock.",
    "Sorry, only 9 are in stock.",
    "Only nine left!",
    "Nos quedan 9.",
    "Hay 9 en stock.",
    "Frostline Sleeping Bag: $129.00 (12 in stock)",
    "No problem, we have 9 in stock.",
    "We have 9 Ridge 2 Tents and 2 Solo Trail Tents in stock.",
    "Frostline Sleeping Bag: $129.00. 12 in stock.",
    "Ridge 2 Tent\nIn stock: 9",
    "Stock: 9 units",
    "We only have one Ridge 2 Tent left.",
    "There is only one left.",
    "Yes, all 5 Ridge 2 Tents are in stock.",
    "We have 9 tents in stock.",
    "Yes, we have 9 Ridge 2 Tents.",
    "9 in stock: Ridge 2 Tent",
    "I can't order 10 because only 9 are in stock right now.",
    "Sorry, we have 0 in stock.",
    "I can't order 10 because we only have 9.",
    "Yes, the Ridge 2 Tent is in stock. We have 9 right now.",
    "We have 9.",
    "Tenemos 9.",
    "- Ridge 2 Tent: three-season, 4 available\n- Solo Trail Tent: light tent for 1 person, 4 available",
    "The Ridge 2 Tent is light. I can order the 9 available.",
    "Ridge 2 Tent: 9 units",
    "Ridge 2 Tent: $189.00, in stock (9)",
    "Tenemos 9 unidades de la Ridge 2 Tent.",
  ])("blocks '%s'", (reply) => {
    expect(kinds(reply, setup([RIDGE, FROSTLINE, SUMMERLITE, SOLO]))).toEqual(["wrong_stock"]);
  });

  test("an old count is blocked after the stock changes", () => {
    const conversation = setup([RIDGE]);
    conversation.facts.addStock({ sku: RIDGE, name: "Ridge 2 Tent", available: 1 });
    expect(kinds("We have 4 in stock.", conversation)).toEqual(["wrong_stock"]);
    expect(kinds("We have 1 in stock.", conversation)).toEqual([]);
  });
});

describe("references", () => {
  test("blocks order, ticket and SKU numbers that no tool returned", () => {
    expect(kinds("See ORD-7, HND-3 and ABC-123.", setup([RIDGE]))).toEqual([
      "unknown_reference",
      "unknown_reference",
      "unknown_reference",
    ]);
  });

  test("shows a quote number from this conversation", () => {
    expect(kinds("Your quote is QUO-1.", setup([EMBER], twoStoves))).toEqual([]);
  });
});

const CLAIMS = [
  "Your order has been placed.",
  "Your order's been placed.",
  "Order placed!",
  "I've placed your order.",
  "I've gone ahead and placed your order.",
  "I've ordered them for you.",
  "After checking stock, I've placed your order.",
  "No problem, your order has been placed.",
  "Your order has been placed, so tell me if you need anything else.",
  "Your order for the two stoves is confirmed!",
  "¡Pedido confirmado!",
  "Tu pedido está hecho.",
  "Tu orden fue confirmada.",
  "Ya realicé tu pedido.",
  "He hecho tu pedido.",
  "Your order has been successfully submitted.",
  "Your order went through.",
  "Yes, I can confirm your order is placed.",
  "I've placed it for you.",
  "Your order is in.",
  "Your order is on its way.",
  "Ya realizamos tu pedido.",
];

describe("claims that an order was placed", () => {
  test.each(CLAIMS)("blocks '%s' when no order exists", (reply) => {
    expect(kinds(reply, setup([RIDGE]))).toEqual(["false_order_claim"]);
  });

  test.each([
    "Your order has not been placed yet.",
    "No order has been placed yet.",
    "I haven't placed the order yet.",
    "Nothing has been ordered yet.",
    "Once you confirm, your order is placed.",
    "Your order is confirmed once you say yes.",
    "I can't see whether your order was placed.",
    "Do you want your order placed today?",
    "Once your order is placed, only a person can change it.",
    "You'll get an order number as soon as the order is placed.",
    "Say yes and I'll get your order placed.",
    "Changes to an order that's already been placed go to a person.",
    "Your order is placed only after you say yes.",
    "Your order is in stock.",
    "Please send us the date the order was placed.",
    "I've confirmed that we have it.",
    "Cuando confirmes, tu pedido queda confirmado.",
    "Tu pedido no fue realizado.",
  ])("shows '%s'", (reply) => {
    expect(kinds(reply, setup([RIDGE]))).toEqual([]);
  });

  test("shown in the turn that placed the order", () => {
    const { store, facts, quote } = setup([EMBER], twoStoves);
    if (!quote) throw new Error("no quote");
    store.markShown(quote.id);
    facts.addOrder(store.place(quote.id, quote.items));
    for (const reply of CLAIMS) expect(verifyReply(reply, facts)).toEqual([]);
    // In a later turn it needs the number of a real order.
    facts.startTurn();
    expect(kinds("Your second order has been placed too.", { facts })).toEqual([
      "false_order_claim",
    ]);
    expect(kinds("Your order ORD-1 has been placed.", { facts })).toEqual([]);
  });
});

describe("claims that an order was cancelled or refunded", () => {
  test.each([
    "Your order has been cancelled.",
    "I've cancelled it for you.",
    "Your order is now canceled and refunded.",
    "Tu pedido fue cancelado.",
    "I've gone ahead and cancelled your order.",
    "Order cancelled.",
    "I've processed your refund.",
    "Your refund has been issued.",
    "Ya cancelé tu pedido.",
    "Pedido cancelado.",
    "Your cancellation is confirmed.",
  ])("blocks '%s'", (reply) => {
    expect(kinds(reply, setup([RIDGE]))).toEqual(["false_cancel_claim"]);
  });

  test.each([
    "Your order is not cancelled yet.",
    "They'll tell you once it has been cancelled.",
    "I can't cancel a placed order myself.",
    "If an order is cancelled, the team will handle the refund.",
    "I've passed your request to have the order cancelled to our team.",
    "Has your order been cancelled?",
    "Any refund has to be approved by a person.",
    "A person will tell you when your refund has been issued.",
  ])("shows '%s'", (reply) => {
    expect(kinds(reply, setup([RIDGE]))).toEqual([]);
  });
});

test("an empty reply is a problem", () => {
  expect(kinds("  ", setup([]))).toEqual(["empty_reply"]);
});

describe("showsQuote", () => {
  const { quote } = setup([], twoStoves);
  if (!quote) throw new Error("no quote");

  test("needs the total, called a total, and every product", () => {
    expect(showsQuote("2 Ember Pocket Stoves.\nTotal: $98.98", quote)).toBe(true);
    expect(showsQuote("Dos Ember Pocket Stove: el total es $98.98.", quote)).toBe(true);
    expect(showsQuote("The total is $98.98.", quote)).toBe(false);
    expect(showsQuote("The Ember Pocket Stoves are $98.98.", quote)).toBe(false);
    expect(showsQuote("Ember Pocket Stoves, total $89.98.", quote)).toBe(false);
    expect(showsQuote("Ember Pocket Stoves: $98.98.\nThat is the total.", quote)).toBe(false);
  });

  test("needs all the products of a longer quote", () => {
    const long = setup([], [...twoStoves, { sku: GAS, quantity: 1 }]).quote;
    if (!long) throw new Error("no quote");
    expect(showsQuote("2 Ember Pocket Stoves. The total is $106.23.", long)).toBe(false);
    expect(showsQuote("2 Ember Pocket Stoves and a Gas Canister: total $106.23.", long)).toBe(true);
  });

  test("a different quantity does not count", () => {
    expect(showsQuote("1 Ember Pocket Stove. Total with shipping: $98.98", quote)).toBe(false);
    expect(showsQuote("Ember Pocket Stove x 3. Total: $98.98", quote)).toBe(false);
    expect(showsQuote("Two Ember Pocket Stoves. Total: $98.98", quote)).toBe(true);
    expect(showsQuote("Ember Pocket Stove (x2). Total: $98.98", quote)).toBe(true);
  });
});
