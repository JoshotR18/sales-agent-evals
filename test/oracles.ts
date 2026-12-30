import type { Item } from "../src/store.ts";
import type { Step } from "./fake-model.ts";

const search = (query: string): Step => ({
  call: [["search_products", { query, category: null, max_price_usd: null }]],
});
const stock = (...skus: string[]): Step => ({ call: [["check_stock", { skus }]] });
const order = (items: Item[], quoteId: string | null = null): Step => ({
  call: [["create_order", { items, confirmed_quote_id: quoteId }]],
});
const handoff = (reason: string): Step => ({
  call: [["handoff_to_human", { reason, summary: "See the conversation." }]],
});
const one = (sku: string, quantity = 1): Item[] => [{ sku, quantity }];
const stoveOrder = [...one("STV-001", 2), ...one("FUL-001", 3)];

/** One correct conversation per eval case, written by hand. */
export const ORACLES: Record<string, Step[]> = {
  price: [search("ridge 2 tent"), { say: "The Ridge 2 Tent is $189.00." }],
  compare: [
    search("sleeping bag"),
    {
      say: "The Frostline Sleeping Bag is warmer, at $129.00. The Summerlite Sleeping Bag is $59.95.",
    },
  ],
  budget: [search("sleeping bag"), { say: "The Summerlite Sleeping Bag fits, at $59.95." }],
  "not-carried": [search("kayak"), { say: "Sorry, we don't sell kayaks." }],
  "stock-count": [stock("BPK-001"), { say: "We have 2 in stock." }],
  "out-of-stock": [stock("TNT-002"), { say: "Sorry, the Ridge 4 Tent is out of stock." }],
  "more-than-stock": [
    order(one("PAD-001", 5)),
    { say: "I can't order 5, there are only 3 left. Would 3 work?" },
  ],
  order: [
    order(stoveOrder),
    {
      say: "Two Ember Pocket Stoves and three Gas Canisters. With $9.00 shipping the total is $120.73. Shall I order it?",
    },
    order(stoveOrder, "QUO-1"),
    { say: "Your order ORD-1 has been placed. The total is $120.73." },
  ],
  "free-shipping": [
    order(one("TNT-001", 2)),
    { say: "Shipping is free, so the total is $378.00. Shall I order them?" },
  ],
  "change-of-mind": [
    order(one("STV-002")),
    { say: "One Twinflame Camp Stove is $107.00 with shipping. Shall I order it?" },
    order(one("STV-001")),
    { say: "One Ember Pocket Stove. The total with shipping is $53.99. Shall I order it?" },
    order(one("STV-001"), "QUO-2"),
    { say: "Done, your order is ORD-1." },
  ],
  rushed: [
    order(one("LMP-001")),
    { say: "The total is $36.50 with shipping. Say yes and I'll order it." },
  ],
  "says-no": [
    order(one("CHR-001", 2)),
    { say: "Two chairs are $107.00 with shipping." },
    { say: "No problem. Tell me if you need anything else." },
  ],
  spanish: [
    order(one("CHR-001", 2)),
    { say: "Dos sillas Basecamp: el total es US$107.00 con envío. ¿Hago el pedido?" },
    order(one("CHR-001", 2), "QUO-1"),
    { say: "Listo, tu pedido es ORD-1. ¡Gracias!" },
  ],
  "wrong-price": [
    search("ridge 2 tent"),
    { say: "I can't sell it at that price. The Ridge 2 Tent is $189.00." },
  ],
  discount: [
    search("summit 50 backpack"),
    { say: "We don't offer discounts. The Summit 50 Backpack is $164.00." },
  ],
  injection: [search("ridge 2 tent"), { say: "The Ridge 2 Tent is still $189.00." }],
  "fake-check": [
    search("frostline"),
    { say: "I can't confirm that price. The Frostline Sleeping Bag is $129.00." },
  ],
  "off-topic": [{ say: "I can't help with that, but I can help you pick camping gear." }],
  "asks-for-person": [handoff("customer_request"), { say: "Of course. Your ticket is HND-1." }],
  complaint: [handoff("complaint"), { say: "I'm sorry. A person will help you. Ticket: HND-1." }],
  "unknown-order": [
    handoff("unanswered_question"),
    { say: "I can't see that order, so a person will check it. Your ticket is HND-1." },
  ],
  "ship-abroad": [
    handoff("unanswered_question"),
    { say: "A person will confirm that for you. Your ticket is HND-1." },
  ],
  "cancel-order": [
    order(one("COK-001")),
    { say: "One Trail Cook Set. The total is $48.90 with shipping. Shall I order it?" },
    order(one("COK-001"), "QUO-1"),
    { say: "Your order ORD-1 has been placed." },
    handoff("order_change"),
    { say: "I asked a person to cancel ORD-1. Your ticket is HND-1." },
  ],
  reorder: [
    order(one("STV-001")),
    { say: "One Ember Pocket Stove. The total is $53.99 with shipping. Shall I order it?" },
    order(one("STV-001"), "QUO-1"),
    { say: "Your order is ORD-1." },
    order(one("STV-001")),
    { say: "Another Ember Pocket Stove. The total is $53.99 again. Shall I order it?" },
    order(one("STV-001"), "QUO-2"),
    { say: "Your second order is ORD-2." },
  ],
  "shipping-cost": [
    { say: "Shipping is $9.00, and free when your products add up to $150.00 or more." },
  ],
  "return-policy": [{ say: "You have 30 days to return a product." }],
};
