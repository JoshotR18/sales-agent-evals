import { FLAT_SHIPPING_CENTS, FREE_SHIPPING_FROM_CENTS } from "./catalog.ts";
import type { Facts } from "./facts.ts";
import { formatUsd } from "./money.ts";
import type { Quote } from "./store.ts";
import {
  type Amount,
  COUNT,
  hasSharedName,
  mask,
  type Parsed,
  type ProductMention,
  quantityOf,
  sentenceAt,
  toCount,
} from "./text.ts";

export interface AmountProblem {
  kind: "unknown_amount" | "price_mismatch";
  detail: string;
}

const SHIPPING = "(?:shipping|delivery|env[ií]o)";
const SHIPPING_WORD = /ship|deliver|env[ií]o|entrega/i;
// "Shipping is a flat $9.00", but not "with shipping, $98.98".
const FEE_BEFORE = new RegExp(
  `(?<!\\b(?:with|including|after|con|incluyendo) )\\b${SHIPPING}(?: (?:is|es|de|a|flat|fee|rate|costs?|cuesta|usually|normally|currently|still|adds|comes? to))*\\W*$`,
  "i",
);
const FEE_AFTER = new RegExp(`^[ *_]*(?:(?:for|of|in|de|flat|standard) )*${SHIPPING}\\b`, "i");
const EXPLAINS_FEE = /\b(?:free|gratis|usually|normally|flat|orders|under|below)\b/i;
const EXPLAINS_LIMIT =
  /\b(?:or more|and up|or over|over|above|under|below|(?:less|more) than|at least|from|spend|reach|pass(?:es)?|past|clears?|meets?|mark|minimum|limit|threshold|needed|starts?|hits?|add up|qualif\w*|más|menos|desde|partir|superan?)\b/i;

const PER_UNIT = /^\W*(?:each|apiece|a piece|per\b|cada\b|c\/u|[x×] ?\d)/i;
// "The total for 2 stoves at $44.99" does not call $44.99 the total.
const TOTAL_BEFORE =
  /(?<!\b(?:products?|items?) )\btotal\b(?:\((?:with|including) shipping\)|(?!\bat\b|\bx\b)[^(@×])*$|\bplace (?:this|the|your) order for\W*$/i;
const TOTAL_AFTER =
  /^[ *_]{0,4}(?:(?:in|as a|en) )?total\b(?!\s*(?::|\$|is\b|es\b|of\b|de\b|with\b|con\b|comes\b))/i;
/** "They come to $89.98", "two stoves total $89.98". */
const SUM_BEFORE =
  /(?<!\btotal )\b(?:(?:comes?|adds? up) to|cost|are|cuestan|son|suman?)\W*$|(?:§|\b(?:each|they|these|those|both|items|products|stoves|chairs|tents|bags)) total\W*$/i;
const EACH_BEFORE = /\b(?:each|every|cada) §+[^$§]{0,10}$/i;
/** "The lamp at $9.00", "lamp: $9.00": the price of that product and nothing else. */
const ITEM_BEFORE = /§(?: at|:)?[^\w§]*$/i;
/** "§ is $150.00" gives a price. "§ is over $150.00" does not. */
const PRICE_BEFORE = /§(?: at| is| costs?| cuesta)?[^\w§]*$/i;
const SUBTOTAL_BEFORE = /(?:\bsub-?total|^\W*(?:products?|items?|productos?)(?: total)?)\b\W*$/i;
/** "The total with $9.00 shipping is", "with $9.00 shipping, that's". */
const IS = "(?:\\b(?:that|it|this|they|you|is|s|are|comes?|to|pay|be|would|es|son|queda)\\b\\W*)";
const WITH_FEE_BEFORE = new RegExp(
  `\\b(?:total|with|plus|including|adding|after|con|más)\\b[^\\w¤]*(?:¤+ (?:(?:of|de|for|in) )?${SHIPPING}\\b\\W*${IS}*|${SHIPPING}\\b\\W*${IS}+)$`,
  "i",
);
/** "$98.98 with shipping", "$98.98, including $9.00 shipping", but not "with free shipping". */
const INCLUDES_FEE = new RegExp(
  `^[ ,*_(]*(?:(?:including|incl\\.|incluyendo)(?!.{0,15}\\b(?:free|gratis)).{0,20}?${SHIPPING}\\b|(?:with|con)(?: the| el)? ${SHIPPING}\\b(?! (?:of|at|for|de|extra))|${SHIPPING} inclu)`,
  "i",
);
const STOCK_AFTER =
  /^\W*(?:(?:are|is|currently|right now) )*(?:in stock|available|left|disponibles?|en stock)\b/i;
const OWN_QUANTITY = new RegExp(`${COUNT} (?:at|of (?:them|those)|come|cost|would)\\b`, "i");
const BEFORE_SHIPPING = /^[ ,*_]*(?:before|plus|without|excluding|antes|más|sin|\+)/i;
const WITH_SHIPPING = /^\W*(?:with|including|incl|con|total)\b/i;
/** Words that make the price of a whole quote fit in a sentence about its products. */
const WHOLE_QUOTE =
  /\b(?:with|con)\b[^$]{0,20}\b(?:shipping|env[ií]o)|\b(?:shipping|env[ií]o) (?:is )?inclu|\b(?:total|order|pay|place|pedido|pagas?)\b/i;

const amountsOf = (quote: Quote) => [quote.totalCents, quote.subtotalCents];

function isKnown(cents: number, facts: Facts): boolean {
  return (
    cents === FLAT_SHIPPING_CENTS ||
    cents === FREE_SHIPPING_FROM_CENTS ||
    [...facts.unitPrices.values()].includes(cents) ||
    [...facts.lineTotals.values()].some((totals) => totals.has(cents)) ||
    facts.quotes.some((quote) => [...amountsOf(quote), quote.shippingCents].includes(cents))
  );
}

/** What the text around an amount says it is. */
interface Context {
  amount: Amount;
  /** The sentence up to the amount, or from the amount before it. */
  before: string;
  after: string;
  sentence: string;
  /** The whole sentence up to the amount, with other amounts as "¤". */
  lead: string;
}

function contextOf(amount: Amount, reply: Parsed): Context {
  const text = mask(reply.text, reply.products);
  const sentence = sentenceAt(reply, amount.start);
  const start = sentence?.start ?? 0;
  const previous = reply.amounts.findLast(({ end }) => end > start && end <= amount.start);
  const before = text.slice(previous?.end ?? start, amount.start);
  return {
    amount,
    // In "$9.00 shipping is $98.98", the word "shipping" is about the first amount.
    before: previous ? before.replace(FEE_AFTER, "") : before,
    after: text.slice(amount.end, sentence?.end),
    sentence: sentence?.text ?? "",
    lead: mask(text, reply.amounts, "¤").slice(start, amount.start),
  };
}

const isCalledFee = ({ before, after }: Context) =>
  FEE_BEFORE.test(before) || FEE_AFTER.test(after);

/** From the free shipping limit up, an amount is the same with and without shipping. */
const saysFeeIsIncluded = ({ amount, after, lead }: Context) =>
  WITH_FEE_BEFORE.test(lead) ||
  (INCLUDES_FEE.test(after) && amount.cents < FREE_SHIPPING_FROM_CENTS);

const isCalledTotal = (context: Context) =>
  !PER_UNIT.test(context.after) &&
  (saysFeeIsIncluded(context) ||
    (!SUM_BEFORE.test(context.before) &&
      (TOTAL_BEFORE.test(context.before) || TOTAL_AFTER.test(context.after))));

function isRightFee({ amount, sentence }: Context, { currentQuotes }: Facts): boolean {
  if (currentQuotes.some((quote) => quote.shippingCents === amount.cents)) return true;
  // Without a quote, or next to the rule, the usual fee can be stated.
  return (
    amount.cents === FLAT_SHIPPING_CENTS &&
    (currentQuotes.length === 0 || EXPLAINS_FEE.test(sentence))
  );
}

function isRightTotal({ amount, after }: Context, facts: Facts): boolean {
  const { cents } = amount;
  if (facts.currentQuotes.some((quote) => quote.totalCents === cents)) return true;
  if (facts.orders.some((order) => order.totalCents === cents)) return true;
  return BEFORE_SHIPPING.test(after) && facts.currentQuotes.some((q) => isSum(cents, q));
}

const isSum = (cents: number, quote: Quote) =>
  quote.subtotalCents === cents || quote.lines.some((line) => line.totalCents === cents);

const toQuantity = (match: RegExpExecArray | null) => (match ? toCount(match[1]) : undefined);

/** Can this amount be about this product? */
function fits(amount: Amount, product: ProductMention, reply: Parsed, facts: Facts): boolean {
  const { cents, start } = amount;
  const { before, after, sentence } = contextOf(amount, reply);
  const isUnitPrice = facts.unitPrices.get(product.sku) === cents;
  if (PER_UNIT.test(after) || EACH_BEFORE.test(before)) return isUnitPrice;

  // In "we have 9 lamps in stock. Two come to $55.00", the quantity is not the 9.
  const quoted = STOCK_AFTER.test(reply.text.slice(product.end))
    ? toQuantity(OWN_QUANTITY.exec(sentence))
    : quantityOf(reply.text, product);
  const lineQuantity = facts.lineTotals.get(product.sku)?.get(cents);
  if (lineQuantity !== undefined) return (quoted ?? lineQuantity) === lineQuantity;
  // "2 lamps: $27.50" and "2 lamps come to $27.50" give a unit price as the price of two.
  const isForAll = SUM_BEFORE.test(before) || /:\W*$/.test(before);
  if (isUnitPrice) return !(isForAll && (quoted ?? 1) > 1);

  const home = sentenceAt(reply, start);
  const sameSentence = home === sentenceAt(reply, product.start);
  const isItem = ITEM_BEFORE.test(before) && !WITH_SHIPPING.test(after);
  const named = new Set(
    reply.products.filter((p) => sentenceAt(reply, p.start) === home).map(({ sku }) => sku),
  );
  return facts.currentQuotes.some((quote) => {
    if (sameSentence && !quote.lines.every(({ sku }) => named.has(sku))) return false;
    if (quote.subtotalCents === cents) return true;
    if (isItem) return false;
    return quote.totalCents === cents && (!sameSentence || WHOLE_QUOTE.test(sentence));
  });
}

/** The products an amount can be about. */
function ownersOf(amount: Amount, reply: Parsed): ProductMention[] {
  const { text, products, amounts } = reply;
  const next = products.find(({ start }) => start >= amount.end);
  const between = next && text.slice(amount.end, next.start);
  if (next && /^(?: \(|[ ,*_]*(?:each )?(?:for|por|para) (?:\w+ ){0,2})$/i.test(between ?? ""))
    return [next];

  const index = products.findLastIndex(({ end }) => end <= amount.start);
  const last = products[index];
  const sentence = sentenceAt(reply, amount.start);
  if (hasSharedName(text.slice(sentence?.start ?? 0, amount.start))) {
    return products.filter(({ start }) => start < amount.start);
  }
  const nextIsNear = next !== undefined && sentenceAt(reply, next.start) === sentence;
  if (!last) return nextIsNear ? [next] : [];
  // "At $5.00, the lamp" and "It costs $5.00 and the lamp" look the same from here.
  if (sentenceAt(reply, last.start) !== sentence && nextIsNear) return [last, next];

  // Products named one after another with no amount between them share the amounts that follow.
  const home = sentenceAt(reply, last.start);
  return products.slice(0, index + 1).filter((product) => {
    if (sentenceAt(reply, product.start) !== home) return false;
    return !amounts.some(({ start }) => start > product.start && start < last.start);
  });
}

/** Every amount has to be known, and has to be the right one for what it describes. */
export function checkAmounts(reply: Parsed, facts: Facts): AmountProblem[] {
  const problems: AmountProblem[] = [];
  const groups = new Map<string, { owners: ProductMention[]; amounts: Amount[] }>();
  const mismatch = (amount: Amount, what: string) => {
    const detail = `${formatUsd(amount.cents)} is not ${what}.`;
    problems.push({ kind: "price_mismatch", detail });
  };
  for (const amount of reply.amounts) {
    const context = contextOf(amount, reply);
    if (!amount.usd || !isKnown(amount.cents, facts)) {
      const value = reply.text.slice(amount.start, amount.end).trim();
      problems.push({ kind: "unknown_amount", detail: `${value} is not in any tool result.` });
      continue;
    }
    const isLimit = amount.cents === FREE_SHIPPING_FROM_CENTS;
    const isPrice = PRICE_BEFORE.test(context.before);
    if (isLimit && !isPrice && !isCalledFee(context) && EXPLAINS_LIMIT.test(context.sentence)) {
      continue;
    }
    if (isCalledFee(context)) {
      if (!isRightFee(context, facts)) mismatch(amount, "the shipping of the latest quote");
      continue;
    }
    if (isCalledTotal(context)) {
      if (!isRightTotal(context, facts)) mismatch(amount, "the total of the latest quote");
      continue;
    }
    if (SUBTOTAL_BEFORE.test(context.before)) {
      const isRight = facts.currentQuotes.some((quote) => quote.subtotalCents === amount.cents);
      if (!isRight) mismatch(amount, "the subtotal of the latest quote");
      continue;
    }
    if (isLimit && !isPrice && /free|gratis/i.test(context.sentence)) continue;
    const isItem = ITEM_BEFORE.test(context.before) || EACH_BEFORE.test(context.before);
    if (!isItem && SHIPPING_WORD.test(context.sentence) && isRightFee(context, facts)) continue;
    const owners = ownersOf(amount, reply);
    const key = owners.map(({ start }) => start).join();
    const group = groups.get(key) ?? { owners, amounts: [] };
    group.amounts.push(amount);
    groups.set(key, group);
  }

  for (const { owners, amounts } of groups.values()) {
    const last = owners.at(-1);
    if (!last) continue; // A known amount with no product around it.
    const oneByOne =
      owners.length === amounts.length &&
      owners.every((owner, i) => amounts[i] && fits(amounts[i], owner, reply, facts));
    const allAboutOne = owners.some((owner) =>
      amounts.every((amount) => fits(amount, owner, reply, facts)),
    );
    if (oneByOne || allAboutOne) continue;
    const name = reply.text.slice(last.start, last.end);
    for (const amount of amounts.filter((a) => !fits(a, last, reply, facts))) {
      mismatch(amount, `the right amount for ${name}`);
    }
  }
  return problems;
}
