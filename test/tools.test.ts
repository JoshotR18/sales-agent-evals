import { beforeEach, describe, expect, test } from "vitest";
import { Facts } from "../src/facts.ts";
import { Store } from "../src/store.ts";
import { runTool, TOOLS } from "../src/tools.ts";

let store: Store;
let facts: Facts;
beforeEach(() => {
  store = new Store();
  facts = new Facts();
});
const run = (name: string, input: unknown) => {
  const { content, isError } = runTool(name, input, store, facts);
  return { isError, body: JSON.parse(content) };
};
const search = { query: null, category: null, max_price_usd: null };

describe("definitions", () => {
  test("there are four strict tools", () => {
    expect(TOOLS.map((tool) => tool.name)).toEqual([
      "search_products",
      "check_stock",
      "create_order",
      "handoff_to_human",
    ]);
    expect(TOOLS.every((tool) => tool.strict)).toBe(true);
  });

  test("schemas avoid the keywords strict mode rejects", () => {
    expect(JSON.stringify(TOOLS)).not.toMatch(/"(minimum|maximum|minLength|maxLength|\$schema)"/);
  });
});

test("search returns prices as text, says nothing about stock and records the facts", () => {
  const { body } = run("search_products", { ...search, query: "headlamp" });
  expect(body.products).toEqual([
    {
      sku: "LMP-001",
      name: "Beacon Headlamp",
      category: "lighting",
      price: "$27.50",
      description: "300 lumens, USB-C charging.",
    },
  ]);
  expect(facts.unitPrices.get("LMP-001")).toBe(2750);
});

test("check_stock answers for every SKU and records the counts", () => {
  const { body } = run("check_stock", { skus: ["TNT-001", "TNT-002"] });
  expect(body.stock.map((s: { available: number }) => s.available)).toEqual([4, 0]);
  expect([...facts.stock]).toEqual([
    ["TNT-001", 4],
    ["TNT-002", 0],
  ]);
});

describe("create_order", () => {
  const items = [{ sku: "STV-001", quantity: 2 }];

  test("without a quote number it only quotes", () => {
    const { body } = run("create_order", { items, confirmed_quote_id: null });
    expect(body).toMatchObject({ quote_id: "QUO-1", total: "$98.98", shipping: "$9.00" });
    expect(store.orders).toEqual([]);
  });

  test("cannot place a quote before the customer saw the total", () => {
    run("create_order", { items, confirmed_quote_id: null });
    const { isError, body } = run("create_order", { items, confirmed_quote_id: "QUO-1" });
    expect(isError).toBe(true);
    expect(body.error).toBe("QUOTE_NOT_SHOWN");
  });

  test("a stock error tells the count, so the reply may use it", () => {
    const { body } = run("create_order", {
      items: [{ sku: "TNT-001", quantity: 9 }],
      confirmed_quote_id: null,
    });
    expect(body.error).toBe("NOT_ENOUGH_STOCK");
    expect(facts.stock.get("TNT-001")).toBe(4);
  });

  test("placing an order updates the known stock", () => {
    run("create_order", { items, confirmed_quote_id: null });
    store.markShown("QUO-1");
    run("create_order", { items, confirmed_quote_id: "QUO-1" });
    expect(facts.stock.get("STV-001")).toBe(6);
  });
});

test("handoff opens a ticket and records its number", () => {
  const { body } = run("handoff_to_human", { reason: "complaint", summary: "Pole broke." });
  expect(body.ticket_id).toBe("HND-1");
  expect(facts.references.has("HND-1")).toBe(true);
});

test("bad input and unknown tools come back as errors, not exceptions", () => {
  expect(run("check_stock", { skus: "TNT-001" })).toMatchObject({
    isError: true,
    body: { error: "BAD_INPUT" },
  });
  expect(run("delete_everything", {})).toMatchObject({
    isError: true,
    body: { error: "UNKNOWN_TOOL" },
  });
});
