import {
  FLAT_SHIPPING_CENTS,
  FREE_SHIPPING_FROM_CENTS,
  INITIAL_STOCK,
  PRODUCTS,
  type Product,
} from "./catalog.ts";

export interface Item {
  sku: string;
  quantity: number;
}

export interface StockLevel {
  sku: string;
  name: string;
  available: number;
}

export interface Totals {
  items: Item[];
  lines: { sku: string; name: string; quantity: number; unitCents: number; totalCents: number }[];
  subtotalCents: number;
  shippingCents: number;
  totalCents: number;
}

export interface Quote extends Totals {
  id: string;
}

export interface Order extends Totals {
  id: string;
  quoteId: string;
}

export interface Ticket {
  id: string;
  reason: string;
  summary: string;
}

export interface SearchFilters {
  query?: string | null;
  category?: string | null;
  maxPriceUsd?: number | null;
}

/** A request the store turns down. The message is written for the model to read. */
export class StoreError extends Error {
  readonly code: string;
  readonly stock: StockLevel | undefined;

  constructor(code: string, message: string, stock?: StockLevel) {
    super(message);
    this.code = code;
    this.stock = stock;
  }
}

const words = (text: string): string[] =>
  (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).map((word) => word.replace(/(?<=..)s$/, ""));

/** One entry per SKU, in SKU order, so two lists with the same content compare equal. */
function mergeItems(items: readonly Item[]): Item[] {
  const quantities = new Map<string, number>();
  for (const { sku, quantity } of items) {
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new StoreError("BAD_QUANTITY", `Quantity for ${sku} must be a whole number above 0.`);
    }
    quantities.set(sku, (quantities.get(sku) ?? 0) + quantity);
  }
  if (quantities.size === 0) throw new StoreError("EMPTY_ORDER", "The order has no items.");
  return [...quantities]
    .map(([sku, quantity]) => ({ sku, quantity }))
    .sort((a, b) => a.sku.localeCompare(b.sku));
}

export class Store {
  readonly orders: Order[] = [];
  readonly tickets: Ticket[] = [];
  readonly #products: Map<string, Product>;
  readonly #stock: Map<string, number>;
  readonly #quotes = new Map<string, Quote>();
  readonly #shown = new Set<string>();

  constructor(products: readonly Product[] = PRODUCTS, stock = INITIAL_STOCK) {
    this.#products = new Map(products.map((product) => [product.sku, product]));
    this.#stock = new Map(Object.entries(stock));
  }

  search({ query, category, maxPriceUsd }: SearchFilters): Product[] {
    const wanted = words(query ?? "");
    const maxCents = maxPriceUsd == null ? Number.POSITIVE_INFINITY : Math.round(maxPriceUsd * 100);
    return [...this.#products.values()]
      .filter((p) => (!category || p.category === category) && p.priceCents <= maxCents)
      .map((product) => {
        const own = new Set(words(`${product.name} ${product.category} ${product.description}`));
        return { product, score: wanted.filter((word) => own.has(word)).length };
      })
      .filter(({ score }) => wanted.length === 0 || score > 0)
      .sort((a, b) => b.score - a.score)
      .map(({ product }) => product);
  }

  stockOf(sku: string): StockLevel {
    const { name } = this.#product(sku);
    return { sku, name, available: this.#stock.get(sku) ?? 0 };
  }

  quote(items: readonly Item[]): Quote {
    const quote = { id: `QUO-${this.#quotes.size + 1}`, ...this.#price(items) };
    this.#quotes.set(quote.id, quote);
    return quote;
  }

  /** Call when a reply with this quote's total has reached the customer. */
  markShown(quoteId: string): void {
    this.#shown.add(quoteId);
  }

  place(quoteId: string, items: readonly Item[]): Order {
    const quote = this.#quotes.get(quoteId);
    if (!quote) throw new StoreError("UNKNOWN_QUOTE", `There is no quote ${quoteId}.`);
    if (JSON.stringify(mergeItems(items)) !== JSON.stringify(quote.items)) {
      throw new StoreError("ITEMS_CHANGED", `The items differ from ${quoteId}. Make a new quote.`);
    }
    const existing = this.orders.find((order) => order.quoteId === quoteId);
    if (existing) return existing;
    if (!this.#shown.has(quoteId)) {
      throw new StoreError(
        "QUOTE_NOT_SHOWN",
        `The customer has not seen the total of ${quoteId}. Tell them the total and wait for a yes.`,
      );
    }
    const totals = this.#price(quote.items);
    for (const { sku, quantity } of quote.items) {
      this.#stock.set(sku, this.stockOf(sku).available - quantity);
    }
    const order = { id: `ORD-${this.orders.length + 1}`, quoteId, ...totals };
    this.orders.push(order);
    return order;
  }

  handoff(reason: string, summary: string): Ticket {
    const ticket = { id: `HND-${this.tickets.length + 1}`, reason, summary };
    this.tickets.push(ticket);
    return ticket;
  }

  #product(sku: string): Product {
    const product = this.#products.get(sku);
    if (!product) throw new StoreError("UNKNOWN_SKU", `There is no product with SKU ${sku}.`);
    return product;
  }

  #price(requested: readonly Item[]): Totals {
    const items = mergeItems(requested);
    const lines = items.map(({ sku, quantity }) => {
      const { name, priceCents } = this.#product(sku);
      const stock = this.stockOf(sku);
      if (stock.available < quantity) {
        const message = `Only ${stock.available} of ${sku} available, ${quantity} requested.`;
        throw new StoreError("NOT_ENOUGH_STOCK", message, stock);
      }
      return { sku, name, quantity, unitCents: priceCents, totalCents: priceCents * quantity };
    });
    const subtotalCents = lines.reduce((sum, line) => sum + line.totalCents, 0);
    const shippingCents = subtotalCents >= FREE_SHIPPING_FROM_CENTS ? 0 : FLAT_SHIPPING_CENTS;
    const totalCents = subtotalCents + shippingCents;
    return { items, lines, subtotalCents, shippingCents, totalCents };
  }
}
