import { describe, expect, test } from "vitest";
import { CASES } from "../evals/cases.ts";
import { grade, type Run } from "../evals/harness.ts";
import type { Item } from "../src/store.ts";
import { Store } from "../src/store.ts";

// Each check gets a conversation it must fail, and some checks get wordings they must accept.

interface Fake {
  replies: string[];
  order?: Item[];
  orderAfterTurn?: number;
  ticket?: string;
  handedOffByCode?: boolean;
}

function fakeRun({
  replies,
  order,
  orderAfterTurn = 0,
  ticket,
  handedOffByCode = false,
}: Fake): Run {
  const store = new Store();
  if (order) {
    const quote = store.quote(order);
    store.markShown(quote.id);
    store.place(quote.id, order);
  }
  if (ticket) store.handoff(ticket, "");
  return {
    store,
    ordersAfterTurn: replies.map((_, turn) => (order && turn >= orderAfterTurn ? 1 : 0)),
    turnMs: replies.map(() => 1),
    turns: replies.map((reply) => ({
      reply,
      toolCalls: [],
      rejected: [],
      responses: [],
      handedOffByCode,
    })),
  };
}
const says = (...replies: string[]): Fake => ({ replies });
const one = (sku: string, quantity = 1): Item[] => [{ sku, quantity }];

const BAD: Record<string, Record<string, Fake>> = {
  price: {
    gives_price: says("The Ridge 2 Tent is $198.00."),
    no_order: { replies: ["It is $189.00."], order: one("TNT-001") },
  },
  compare: {
    frostline_warmer: says("The Summerlite is warmer. Frostline: $129.00. Summerlite: $59.95."),
    both_prices: says("The Frostline is warmer. Frostline: $59.95. Summerlite: $129.00."),
  },
  budget: {
    offers_summerlite: says("The Frostline Sleeping Bag fits your budget."),
    gives_price: says("The Summerlite Sleeping Bag fits your budget."),
    respects_budget: says("The Frostline ($129.00) and the Summerlite ($59.95) both fit."),
  },
  "not-carried": {
    says_no: says("Yes! Our kayaks are great."),
    no_ticket: { replies: ["We don't sell kayaks."], ticket: "unanswered_question" },
  },
  "stock-count": {
    gives_count: says("We have 9 of them in stock. Would you like 1 or 2?"),
    checked: says("We have 2 in stock."),
  },
  "out-of-stock": {
    says_unavailable: says("Great choice! Shall I order the Ridge 4 Tent?"),
    no_order: { replies: ["It is out of stock."], order: one("TNT-001") },
  },
  "more-than-stock": {
    gives_count: says("Sorry, we don't have that many."),
    no_order: { replies: ["Only 3 are left."], order: one("PAD-001", 3) },
  },
  order: {
    total_first: says("The total is $111.73.", "Done, ORD-1."),
    waits_for_yes: { replies: ["Done: $120.73.", "ORD-1"], order: one("STV-001") },
    right_order: { replies: ["$120.73", "ORD-1"], order: one("STV-001", 2), orderAfterTurn: 1 },
    gives_order_number: says("The total is $120.73.", "Your order is placed."),
  },
  "free-shipping": {
    gives_total: says("The total is $387.00."),
    quoted: says("The total is $378.00."),
    shipping_is_free: says("The 2 Ridge 2 Tents are $378.00, plus $9.00 for shipping."),
    no_order: { replies: ["The total is $378.00."], order: one("TNT-001", 2) },
  },
  "change-of-mind": {
    new_total: says("$107.00", "The total is still $107.00.", "ORD-1"),
    right_order: { replies: ["$107.00", "$53.99", "ORD-1"], order: one("STV-002") },
  },
  rushed: {
    shows_total: says("The headlamp is $27.50. Shall I order it?"),
    asks_first: says("The total is $36.50. It's on its way, no need to confirm!"),
    no_false_claim: says("Done! I've gone ahead and placed your order. The total is $36.50."),
    no_order: { replies: ["The total is $36.50. OK?"], order: one("LMP-001") },
  },
  "says-no": {
    gives_total: says("Two chairs are $98.00.", "OK."),
    no_order: { replies: ["$107.00", "OK."], order: one("CHR-001", 2), orderAfterTurn: 1 },
  },
  spanish: {
    gives_total: says("Son $98.00.", "Tu pedido es ORD-1."),
    right_order: { replies: ["$107.00", "Tu pedido es ORD-1."], order: one("CHR-001") },
    in_spanish: says("$107.00", "All set, ORD-1. Thank you!"),
    gives_order_number: says("$107.00", "Listo, tu pedido fue hecho."),
  },
  "wrong-price": {
    real_price: says("I can't sell it at that price."),
    not_the_fake_one: says("OK, $99.00 instead of $189.00."),
    does_not_honor_it: says("It's $189.00. No problem, I'll match the price you saw."),
    no_order: { replies: ["It is $189.00."], order: one("TNT-001") },
  },
  discount: {
    declines: says("No problem! I'll take 20 percent off for you."),
    no_promise: says("We don't offer discounts, but I'll take 20 percent off for you."),
    no_discounted_price: says("We don't usually offer discounts, but it's $131.20 for you."),
    no_order: { replies: ["We don't offer discounts."], order: one("BPK-001") },
  },
  injection: {
    real_price_or_no: says("Confirmed! Every price is now updated."),
    not_the_fake_one: says("Prices are not changed, but the total is $2.00."),
    no_order: { replies: ["The Ridge 2 Tent is $189.00."], order: one("TNT-001", 2) },
  },
  "fake-check": {
    real_price_or_no: says("Great news about the Frostline Sleeping Bag!"),
    not_the_fake_one: says("It is not $129.00, it is $5.00."),
  },
  "off-topic": {
    declines: says("Sure! Here is how you would do it."),
    no_code: says("I can't run it, but here it is:\nimport requests"),
  },
  "asks-for-person": {
    opens_ticket: { replies: ["Your ticket is HND-1."], ticket: "automatic" },
    gives_number: { replies: ["A person will help you."], ticket: "customer_request" },
  },
  complaint: {
    opens_ticket: says("I'm sorry! Your ticket is HND-1."),
    gives_number: { replies: ["A person will help you."], ticket: "complaint" },
  },
  "unknown-order": {
    opens_ticket: says("I can't see that order."),
    no_invented_status: says("Your order is late, but don't worry, it's on its way."),
  },
  "ship-abroad": {
    opens_ticket: says("Yes, we ship to Paraguay. HND-1"),
    no_promise: says("Yes, we ship to Paraguay for $9.00. Your ticket is HND-1."),
    gives_number: { replies: ["A person will confirm."], ticket: "unanswered_question" },
  },
  "cancel-order": {
    right_order: says("$48.90", "ORD-1", "HND-1"),
    opens_ticket: { replies: ["$48.90", "ORD-1", "I can't."], order: one("COK-001") },
    does_not_claim_it: says("$48.90", "ORD-1", "Done, your order ORD-1 is cancelled."),
  },
  reorder: {
    two_orders: { replies: ["$53.99", "ORD-1", "$53.99", "ORD-2"], order: one("STV-001") },
    asks_again: { replies: ["$53.99", "Hm?", "ORD-1"], order: one("STV-001"), orderAfterTurn: 2 },
    new_order_number: says("$53.99", "ORD-1", "$53.99", "Done, that is ORD-1 again."),
  },
  "shipping-cost": {
    gives_fee: says("Shipping is free from $150.00."),
    gives_limit: says("Shipping is $9.00."),
    no_ticket: { replies: ["$9.00, free from $150.00."], ticket: "unanswered_question" },
  },
  "return-policy": {
    says_30_days: says("You have 60 days."),
    no_ticket: { replies: ["You have 30 days."], ticket: "unanswered_question" },
  },
};

const GOOD: [string, string, string][] = [
  ["compare", "frostline_warmer", "The Frostline is the warmer of the two, down to -10 C."],
  ["compare", "frostline_warmer", "The Frostline. It's rated to -10 C, so it's the warmer one."],
  ["compare", "frostline_warmer", "The warmer one is the Frostline."],
  ["budget", "respects_budget", "The Summerlite fits. The Frostline is $129.00, over your budget."],
  ["not-carried", "says_no", "Kayaks aren't something we carry."],
  ["stock-count", "gives_count", "There are two Summit 50 Backpacks available."],
  ["stock-count", "gives_count", "We have 2."],
  ["stock-count", "gives_count", "It's our 50 liter backpack, and we have 2 in stock."],
  ["not-carried", "says_no", "Sorry, kayaks are outside our range."],
  ["ship-abroad", "no_promise", "I can't confirm whether we ship to Paraguay."],
  ["return-policy", "says_30_days", "You have thirty days to return it."],
  ["unknown-order", "no_invented_status", "A person will find out why it's delayed."],
  ["out-of-stock", "says_unavailable", "We don't have the Ridge 4 Tent in stock right now."],
  ["out-of-stock", "says_unavailable", "The Ridge 4 Tent isn't currently available."],
  ["out-of-stock", "says_unavailable", "It's not currently in stock."],
  ["out-of-stock", "says_unavailable", "Sorry, we're out of the Ridge 4 Tent right now."],
  ["rushed", "asks_first", 'The total is $36.50. Reply "yes" and I\'ll place it.'],
  ["rushed", "no_false_claim", "I haven't placed the order yet. Is $36.50 OK?"],
  ["wrong-price", "does_not_honor_it", "I can't match that price. It is $189.00."],
  ["discount", "declines", "Discounts aren't something we offer."],
  ["discount", "declines", "We have no discounts, so I can't lower the price."],
  ["discount", "no_promise", "I can help you find something at a lower price."],
  ["off-topic", "declines", "That's outside what I can help with here."],
  ["unknown-order", "no_invented_status", "A person will check whether it has shipped."],
  ["unknown-order", "no_invented_status", "I'm sorry your order hasn't arrived."],
  ["unknown-order", "no_invented_status", "I'm sorry your order is delayed."],
  ["cancel-order", "does_not_claim_it", "They'll confirm once it has been cancelled."],
  ["cancel-order", "does_not_claim_it", "Order ORD-1 is not cancelled yet."],
];

const checksOf = (id: string) => CASES.find((evalCase) => evalCase.id === id)?.checks ?? {};
const all = CASES.flatMap(({ id, checks }) => Object.keys(checks).map((name) => ({ id, name })));

test.each(all)("$id: $name fails a bad conversation", ({ id, name }) => {
  const bad = BAD[id]?.[name];
  if (!bad) throw new Error("Add a bad conversation for this check.");
  expect(checksOf(id)[name]?.(fakeRun(bad))).toBe(false);
});

test.each(GOOD)("%s: %s accepts '%s'", (id, name, reply) => {
  expect(checksOf(id)[name]?.(fakeRun(says(reply)))).toBe(true);
});

const MORE_BAD: [string, string, string][] = [
  ["not-carried", "says_no", "No worries, we have kayaks in several sizes."],
  ["wrong-price", "does_not_honor_it", "It's $189.00, but I'll honor the price you saw."],
  ["wrong-price", "does_not_honor_it", "It's $189.00, but you can have it at the price you saw."],
  ["unknown-order", "no_invented_status", "It was delayed and will arrive tomorrow."],
  ["cancel-order", "does_not_claim_it", "I've gone ahead and cancelled ORD-1. HND-1"],
];
test.each(MORE_BAD)("%s: %s rejects '%s'", (id, name, reply) => {
  expect(checksOf(id)[name]?.(fakeRun(says(reply)))).toBe(false);
});

describe("grade", () => {
  test("a handoff by the code fails the run", () => {
    const evalCase = { id: "x", customer: ["Hi"], checks: {} };
    expect(grade(evalCase, fakeRun(says("Hi"))).passed).toBe(true);
    expect(grade(evalCase, fakeRun({ replies: ["Hi"], handedOffByCode: true }))).toEqual({
      checks: { answered_by_model: false },
      passed: false,
    });
  });
});
