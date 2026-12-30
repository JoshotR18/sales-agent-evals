import type { Product } from "./catalog.ts";
import type { Order, Quote, StockLevel, Ticket } from "./store.ts";

/** What the tools have returned in one conversation. A reply may only state what is in here. */
export class Facts {
  readonly unitPrices = new Map<string, number>();
  /** For each SKU, the quoted line totals and the quantity of each one. */
  readonly lineTotals = new Map<string, Map<number, number>>();
  /** The latest count for each SKU. */
  readonly stock = new Map<string, number>();
  readonly quotes: Quote[] = [];
  /** Order, quote, ticket and SKU numbers. */
  readonly references = new Set<string>();
  readonly orders: Order[] = [];
  #quotesBefore = 0;
  #ordersBefore = 0;

  startTurn(): void {
    this.#quotesBefore = this.quotes.length;
    this.#ordersBefore = this.orders.length;
  }

  get placedThisTurn(): boolean {
    return this.orders.length > this.#ordersBefore;
  }

  /** The quotes of this turn, or the latest one if there are none. */
  get currentQuotes(): Quote[] {
    const thisTurn = this.quotes.slice(this.#quotesBefore);
    return thisTurn.length > 0 ? thisTurn : this.quotes.slice(-1);
  }

  addProducts(products: readonly Product[]): void {
    for (const { sku, priceCents } of products) {
      this.references.add(sku);
      this.unitPrices.set(sku, priceCents);
    }
  }

  addStock({ sku, available }: StockLevel): void {
    this.references.add(sku);
    this.stock.set(sku, available);
  }

  addQuote(quote: Quote): void {
    this.quotes.push(quote);
    this.references.add(quote.id);
    for (const { sku, unitCents, quantity, totalCents } of quote.lines) {
      this.references.add(sku);
      this.unitPrices.set(sku, unitCents);
      const totals = this.lineTotals.get(sku) ?? new Map();
      this.lineTotals.set(sku, totals.set(totalCents, quantity));
    }
  }

  /** An order repeats the amounts of its quote, so only its number is new. */
  addOrder(order: Order): void {
    this.references.add(order.id);
    this.orders.push(order);
  }

  addTicket(ticket: Ticket): void {
    this.references.add(ticket.id);
  }
}
