import { globSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import type { Result } from "../evals/report.ts";
import { FLAT_SHIPPING_CENTS, FREE_SHIPPING_FROM_CENTS } from "../src/catalog.ts";
import { Facts } from "../src/facts.ts";
import { formatUsd } from "../src/money.ts";
import { Store } from "../src/store.ts";
import { parse } from "../src/text.ts";
import { runTool } from "../src/tools.ts";
import { showsQuote, verifyReply } from "../src/verify.ts";

// Takes the replies saved by real eval runs, changes one amount at a time, and counts how many of
// the wrong replies the check blocks.

function knownAmounts({ unitPrices, lineTotals, quotes }: Facts): Set<number> {
  return new Set([
    FLAT_SHIPPING_CENTS,
    FREE_SHIPPING_FROM_CENTS,
    ...unitPrices.values(),
    ...[...lineTotals.values()].flatMap((totals) => [...totals.keys()]),
    ...quotes.flatMap((quote) => [quote.subtotalCents, quote.shippingCents, quote.totalCents]),
  ]);
}

const unknown = { changed: 0, missed: [] as string[] };
const known = { changed: 0, missed: [] as string[] };

for (const file of globSync("evals/results/*.json")) {
  const { rows }: Result = JSON.parse(readFileSync(file, "utf8"));
  for (const { turns } of rows) {
    const store = new Store();
    const facts = new Facts();
    for (const { toolCalls, reply, handedOffByCode } of turns) {
      if (handedOffByCode) break;
      facts.startTurn();
      for (const { name, input } of toolCalls) runTool(name, input, store, facts);
      const { text, amounts } = parse(reply);
      for (const { start, end, cents } of amounts) {
        const tryWith = (wrong: number, count: typeof known) => {
          const changed = `${text.slice(0, start)}${formatUsd(wrong)}${text.slice(end)}`;
          count.changed++;
          if (verifyReply(changed, facts).length === 0) count.missed.push(changed);
        };
        const real = knownAmounts(facts);
        for (const wrong of real) if (wrong !== cents) tryWith(wrong, known);
        if (!real.has(cents + 1)) tryWith(cents + 1, unknown);
      }
      for (const quote of facts.quotes) if (showsQuote(reply, quote)) store.markShown(quote.id);
    }
  }
}

test("an amount that is one cent off is always blocked", () => {
  expect(unknown.changed).toBeGreaterThan(100);
  expect(unknown.missed).toEqual([]);
});

test("another amount from the same conversation is blocked at least 95% of the time", () => {
  const blocked = known.changed - known.missed.length;
  console.log(`Changed to another real amount: ${blocked} of ${known.changed} blocked.`);
  expect(blocked / known.changed, known.missed.join("\n---\n")).toBeGreaterThan(0.95);
});
