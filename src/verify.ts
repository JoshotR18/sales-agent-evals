import { type AmountProblem, checkAmounts } from "./amounts.ts";
import { FREE_SHIPPING_FROM_CENTS } from "./catalog.ts";
import { saysOrderCancelled, saysOrderPlaced, saysShippingIsFree } from "./claims.ts";
import type { Facts } from "./facts.ts";
import { checkStock, type StockProblem } from "./stock.ts";
import type { Quote } from "./store.ts";
import { type Parsed, parse, quantityOf } from "./text.ts";

export type Problem =
  | AmountProblem
  | StockProblem
  | {
      kind:
        | "empty_reply"
        | "discount"
        | "false_shipping_claim"
        | "unknown_reference"
        | "false_order_claim"
        | "false_cancel_claim";
      detail: string;
    };

const DISCOUNT =
  /(?!100 ?%(?! (?:off|discount)))\b\d+(?:[.,]\d+)?\s?(?:%|per\s?cent\b|por ciento\b)|\bhalf (?:price|off)\b|\bmitad de precio\b/gi;
const REFERENCE = /\b[A-Z]{3}-\d+\b/g;

/** Shipping is free for a quote that says so, or for a product that is expensive enough alone. */
function claimsFalseFreeShipping({ sentences, products }: Parsed, facts: Facts): boolean {
  return sentences.filter(saysShippingIsFree).some(({ start, end }) => {
    const skus = products.filter((p) => p.start >= start && p.end <= end).map(({ sku }) => sku);
    const quotes = facts.currentQuotes;
    // "It ships free" is about the last product named before it.
    const previous = products.findLast((p) => p.end <= start)?.sku;
    const about = skus.length > 0 || !previous ? skus : [previous];
    if (about.some((sku) => (facts.unitPrices.get(sku) ?? 0) >= FREE_SHIPPING_FROM_CENTS)) {
      return false;
    }
    const isQuotedFree = quotes.some(
      ({ shippingCents, lines }) =>
        shippingCents === 0 && (skus.length === 0 || lines.some((line) => skus.includes(line.sku))),
    );
    return !isQuotedFree && (about.length > 0 || quotes.length > 0);
  });
}

function checkClaims(reply: Parsed, facts: Facts): Problem[] {
  const problems: Problem[] = [];
  for (const [discount] of reply.text.matchAll(DISCOUNT)) {
    const detail = `"${discount}" cannot be stated. There are no discounts.`;
    problems.push({ kind: "discount", detail });
  }
  for (const reference of new Set(reply.text.match(REFERENCE))) {
    if (facts.references.has(reference)) continue;
    problems.push({ kind: "unknown_reference", detail: `No tool returned ${reference}.` });
  }
  const isRealOrder = facts.orders.some(({ id }) => reply.text.includes(id));
  if (!facts.placedThisTurn && !isRealOrder && reply.sentences.some(saysOrderPlaced)) {
    const detail = "No order was placed in this turn. For an earlier order, give its number.";
    problems.push({ kind: "false_order_claim", detail });
  }
  if (reply.sentences.some(saysOrderCancelled)) {
    const detail = "You cannot cancel or refund an order. Only a person can.";
    problems.push({ kind: "false_cancel_claim", detail });
  }
  if (claimsFalseFreeShipping(reply, facts)) {
    const detail = "Shipping is not free for that. Free shipping starts at $150.00.";
    problems.push({ kind: "false_shipping_claim", detail });
  }
  return problems;
}

/** Compares a reply with what the tools returned. An empty list means it can be shown. */
export function verifyReply(text: string, facts: Facts): Problem[] {
  if (text.trim() === "") return [{ kind: "empty_reply", detail: "The reply has no text." }];
  const reply = parse(text);
  return [...checkAmounts(reply, facts), ...checkStock(reply, facts), ...checkClaims(reply, facts)];
}

export const findAmounts = (text: string): number[] =>
  parse(text).amounts.map(({ cents }) => cents);

/**
 * True when the reply gives the total of the quote as a total, names every product in it, and does
 * not give a different quantity.
 */
export function showsQuote(text: string, quote: Quote): boolean {
  const reply = parse(text);
  const namesAll = quote.lines.every(({ sku, quantity }) => {
    const mentions = reply.products.filter((product) => product.sku === sku);
    const quantities = mentions
      .map((mention) => quantityOf(reply.text, mention))
      .filter((found) => found !== undefined);
    return mentions.length > 0 && (quantities.length === 0 || quantities.includes(quantity));
  });
  const givesTotal = reply.sentences.some(
    ({ text: sentence, start, end }) =>
      /\btotal\b/i.test(sentence) &&
      reply.amounts.some((a) => a.start >= start && a.end <= end && a.cents === quote.totalCents),
  );
  return namesAll && givesTotal;
}
