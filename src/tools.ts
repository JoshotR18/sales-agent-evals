import type Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { CATEGORIES } from "./catalog.ts";
import type { Facts } from "./facts.ts";
import { formatUsd } from "./money.ts";
import { type Store, StoreError, type Totals } from "./store.ts";

export interface ToolOutput {
  content: string;
  isError: boolean;
}

interface Tool {
  definition: Anthropic.Tool;
  run(input: unknown, store: Store, facts: Facts): object;
}

function defineTool<Input extends z.ZodObject>(
  name: string,
  description: string,
  input: Input,
  run: (input: z.infer<Input>, store: Store, facts: Facts) => object,
): Tool {
  // Strict mode rejects number limits, and Zod adds them to every integer.
  const { $schema, ...schema } = z.toJSONSchema(input, {
    override: ({ jsonSchema }) => {
      delete jsonSchema.minimum;
      delete jsonSchema.maximum;
    },
  });
  return {
    definition: {
      name,
      description,
      strict: true,
      input_schema: schema as Anthropic.Tool.InputSchema,
    },
    run: (raw, store, facts) => run(input.parse(raw), store, facts),
  };
}

const describeTotals = (totals: Totals) => ({
  lines: totals.lines.map((line) => ({
    sku: line.sku,
    name: line.name,
    quantity: line.quantity,
    unit_price: formatUsd(line.unitCents),
    line_total: formatUsd(line.totalCents),
  })),
  subtotal: formatUsd(totals.subtotalCents),
  shipping: formatUsd(totals.shippingCents),
  total: formatUsd(totals.totalCents),
});

const tools: Tool[] = [
  defineTool(
    "search_products",
    "Find products in the catalog. All filters are optional and combine. With no filters it returns the whole catalog. The result has names, SKUs, prices and descriptions, but not stock.",
    z.object({
      query: z.string().nullable().describe("English words to look for, such as 'gas stove'."),
      category: z.enum(CATEGORIES).nullable(),
      max_price_usd: z.number().nullable().describe("Highest unit price in dollars."),
    }),
    ({ query, category, max_price_usd }, store, facts) => {
      const products = store.search({ query, category, maxPriceUsd: max_price_usd });
      facts.addProducts(products);
      return {
        products: products.map(({ priceCents, sku, name, category, description }) => ({
          sku,
          name,
          category,
          price: formatUsd(priceCents),
          description,
        })),
      };
    },
  ),
  defineTool(
    "check_stock",
    "Get the units available right now for one or more SKUs.",
    z.object({ skus: z.array(z.string()) }),
    ({ skus }, store, facts) => {
      const stock = skus.map((sku) => store.stockOf(sku));
      for (const level of stock) facts.addStock(level);
      return { stock };
    },
  ),
  defineTool(
    "create_order",
    "Quote or place an order. With confirmed_quote_id null it only calculates: it returns a quote number, line totals, shipping and the total, and nothing is ordered. To place the order, call it again with the same items and that quote number, after the customer has seen the total and agreed.",
    z.object({
      items: z.array(z.object({ sku: z.string(), quantity: z.int() })),
      confirmed_quote_id: z
        .string()
        .nullable()
        .describe("The quote the customer agreed to, or null to get a quote."),
    }),
    ({ items, confirmed_quote_id }, store, facts) => {
      if (confirmed_quote_id === null) {
        const quote = store.quote(items);
        facts.addQuote(quote);
        return { quote_id: quote.id, status: "quote, not ordered", ...describeTotals(quote) };
      }
      const ordersBefore = store.orders.length;
      const order = store.place(confirmed_quote_id, items);
      if (store.orders.length === ordersBefore) {
        const status = `already ordered as ${order.id}, nothing new was ordered`;
        return { status, next_step: "For another order, get a new quote." };
      }
      facts.addOrder(order);
      for (const { sku } of order.items) facts.addStock(store.stockOf(sku));
      return { order_id: order.id, status: "placed", ...describeTotals(order) };
    },
  ),
  defineTool(
    "handoff_to_human",
    "Open a ticket so a person takes over the conversation. Returns the ticket number.",
    z.object({
      reason: z.enum(["customer_request", "complaint", "order_change", "unanswered_question"]),
      summary: z.string().describe("What the customer needs, in one or two sentences."),
    }),
    ({ reason, summary }, store, facts) => {
      const ticket = store.handoff(reason, summary);
      facts.addTicket(ticket);
      return { ticket_id: ticket.id };
    },
  ),
];

export const TOOLS: Anthropic.Tool[] = tools.map((tool) => tool.definition);

const failure = (error: string, message: string): ToolOutput => ({
  content: JSON.stringify({ error, message }),
  isError: true,
});

/** Runs one tool call. Mistakes in the call come back as errors the model can read. */
export function runTool(name: string, input: unknown, store: Store, facts: Facts): ToolOutput {
  const tool = tools.find(({ definition }) => definition.name === name);
  if (!tool) return failure("UNKNOWN_TOOL", `There is no tool called ${name}.`);
  try {
    return { content: JSON.stringify(tool.run(input, store, facts)), isError: false };
  } catch (error) {
    if (error instanceof StoreError) {
      if (error.stock) facts.addStock(error.stock);
      return failure(error.code, error.message);
    }
    if (error instanceof z.ZodError) return failure("BAD_INPUT", z.prettifyError(error));
    throw error;
  }
}
