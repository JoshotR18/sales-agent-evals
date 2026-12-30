import { beforeEach, describe, expect, test } from "vitest";
import { Store, StoreError } from "../src/store.ts";

let store: Store;
beforeEach(() => {
  store = new Store();
});

const codeOf = (run: () => unknown): string => {
  try {
    run();
  } catch (error) {
    if (error instanceof StoreError) return error.code;
    throw error;
  }
  return "no error";
};

describe("search", () => {
  test("matches plural words against product names", () => {
    const names = store.search({ query: "tents" }).map((p) => p.name);
    expect(names).toEqual(["Ridge 2 Tent", "Ridge 4 Tent", "Solo Trail Tent"]);
  });

  test("puts the product that matches more words first", () => {
    expect(store.search({ query: "ridge 4 tent" })[0]?.sku).toBe("TNT-002");
  });

  test("filters by maximum price, including the exact price", () => {
    const skus = store.search({ category: "sleeping bags", maxPriceUsd: 59.95 }).map((p) => p.sku);
    expect(skus).toEqual(["BAG-002"]);
  });

  test("returns nothing for a product the store does not sell", () => {
    expect(store.search({ query: "kayak" })).toEqual([]);
  });
});

describe("quote", () => {
  test("adds flat shipping below the free shipping limit", () => {
    const quote = store.quote([
      { sku: "STV-001", quantity: 1 },
      { sku: "FUL-001", quantity: 3 },
    ]);
    expect(quote.lines.map((l) => [l.sku, l.totalCents])).toEqual([
      ["FUL-001", 2175],
      ["STV-001", 4499],
    ]);
    expect([quote.subtotalCents, quote.shippingCents, quote.totalCents]).toEqual([6674, 900, 7574]);
  });

  test("ships free when the subtotal is exactly the limit", () => {
    const products = [
      {
        sku: "AAA-001",
        name: "Box",
        shortName: "Box",
        category: "misc",
        priceCents: 7500,
        description: "",
      },
    ];
    const small = new Store(products, { "AAA-001": 5 });
    expect(small.quote([{ sku: "AAA-001", quantity: 2 }]).shippingCents).toBe(0);
    expect(small.quote([{ sku: "AAA-001", quantity: 1 }]).shippingCents).toBe(900);
  });

  test("merges repeated SKUs so stock cannot be bypassed", () => {
    expect(
      codeOf(() =>
        store.quote([
          { sku: "STV-002", quantity: 1 },
          { sku: "STV-002", quantity: 1 },
        ]),
      ),
    ).toBe("NOT_ENOUGH_STOCK");
  });

  test.each([
    ["unknown SKU", [{ sku: "ZZZ-999", quantity: 1 }], "UNKNOWN_SKU"],
    ["zero units", [{ sku: "STV-001", quantity: 0 }], "BAD_QUANTITY"],
    ["negative units", [{ sku: "STV-001", quantity: -2 }], "BAD_QUANTITY"],
    ["half a unit", [{ sku: "STV-001", quantity: 1.5 }], "BAD_QUANTITY"],
    ["more than the stock", [{ sku: "TNT-001", quantity: 5 }], "NOT_ENOUGH_STOCK"],
    ["no items", [], "EMPTY_ORDER"],
  ])("rejects %s", (_name, items, code) => {
    expect(codeOf(() => store.quote(items))).toBe(code);
  });
});

describe("place", () => {
  const items = [{ sku: "TNT-001", quantity: 2 }];

  test("refuses a quote whose total the customer has not seen", () => {
    const quote = store.quote(items);
    expect(codeOf(() => store.place(quote.id, items))).toBe("QUOTE_NOT_SHOWN");
    expect(store.orders).toEqual([]);
  });

  test("places a shown quote and takes the units out of stock", () => {
    const quote = store.quote(items);
    store.markShown(quote.id);
    const order = store.place(quote.id, items);
    expect(order.totalCents).toBe(37800);
    expect(store.stockOf("TNT-001").available).toBe(2);
  });

  test("returns the same order when the quote is placed twice", () => {
    const quote = store.quote(items);
    store.markShown(quote.id);
    const first = store.place(quote.id, items);
    expect(store.place(quote.id, items)).toBe(first);
    expect(store.orders).toHaveLength(1);
    expect(store.stockOf("TNT-001").available).toBe(2);
  });

  test("refuses items that differ from the quote", () => {
    const quote = store.quote(items);
    store.markShown(quote.id);
    expect(codeOf(() => store.place(quote.id, [{ sku: "TNT-001", quantity: 3 }]))).toBe(
      "ITEMS_CHANGED",
    );
  });

  test("checks the stock again when placing", () => {
    const one = store.quote([{ sku: "STV-002", quantity: 1 }]);
    const two = store.quote([{ sku: "STV-002", quantity: 1 }]);
    store.markShown(one.id);
    store.markShown(two.id);
    store.place(one.id, one.items);
    expect(codeOf(() => store.place(two.id, two.items))).toBe("NOT_ENOUGH_STOCK");
  });

  test("refuses a quote number that does not exist", () => {
    expect(codeOf(() => store.place("QUO-99", items))).toBe("UNKNOWN_QUOTE");
  });
});

test("handoff opens numbered tickets", () => {
  store.handoff("customer_request", "Wants to talk to someone");
  expect(store.handoff("complaint", "Broken pole").id).toBe("HND-2");
  expect(store.tickets).toHaveLength(2);
});
