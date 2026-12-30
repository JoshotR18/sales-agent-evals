import type { Facts } from "./facts.ts";
import {
  COUNT,
  hasSharedName,
  mask,
  type Parsed,
  type ProductMention,
  sentenceAt,
  toCount,
} from "./text.ts";

export interface StockProblem {
  kind: "wrong_stock";
  detail: string;
}

/** A count in a reply. "All 3 are in stock" needs at least 3. "We have 3" needs exactly 3. */
interface StockCount {
  count: number;
  exact: boolean;
  position: number;
  product?: ProductMention;
}

const IN_STOCK = "(?:in stock|available|left|remaining|disponibles?|en stock)";
const PRODUCT = "§+";
const ARE = "(?:are|is|están|está)";
const FILLER = "(?:currently|right now|still|all|now|both|only|just|exactly|solo|sólo)";
const ALL_OF = /\b(?:all|the|your|those|these|both|los|las|tus|esos|esas)\s+$/i;
/** "We don't have 5", but not "I can't, because only 3 are left". */
const NEGATED =
  /(?:n't|\bnot|\bno)\b(?:(?!\b(?:because|since|but|as|only|porque|pero|solo|sólo)\b)[^.,;:!?\n])*$/i;

/** "9 in stock", "9 units are available", "9 of them left". */
const DIRECT = new RegExp(
  `${COUNT}(?: (?:units?|pieces?|more|unidades?|of (?:them|those|these)))?(?: ${ARE})?(?: ${FILLER})* ${IN_STOCK}\\b`,
  "gi",
);
/** "In stock: 9". */
const LABEL = new RegExp(
  `\\b(?:${IN_STOCK}|stock|availability)(?: \\(|\\W{0,3}: *\\W{0,2})${COUNT}`,
  "gi",
);
const UNITS = new RegExp(`${COUNT} (?:units|unidades)\\b`, "gi");
const IN_ORDER = /\b(?:order|quote|cart|pedido|cotización)\b/i;
const QUEDAN = new RegExp(`\\bquedan?(?: ${FILLER})? ${COUNT}`, "gi");
/** "We have 9 tents in stock". With several products named, it may count kinds of tents. */
const NOUN = new RegExp(`${COUNT} (?:\\w+ )?(?:tents?|stoves?|bags?|pads?) ${IN_STOCK}\\b`, "gi");
/** "9 lamps", where the lamp is a product of the store. */
const OF_PRODUCT = new RegExp(`${COUNT}(?: ?[x×]| of the| of)? ${PRODUCT}`, "gi");
/** What can come between "we have" and a count: other counted products. */
const WE_HAVE = new RegExp(
  `\\b(?:we(?:'ve got| have| currently have| still have| only have)|there(?:'s| is| are)|only|tenemos|hay)(?:[\\s,§]|\\band\\b|\\by\\b|${FILLER}|${COUNT}|\\bof the\\b)*$`,
  "i",
);
/** "We have 9", "we only have 9 right now". */
const WE_HAVE_COUNT = new RegExp(
  `\\b(?:we(?:'ve got| (?:only |currently |still |just )?have)|tenemos)(?: ${FILLER})* ${COUNT}(?= right now| now| at the moment| but| so| ahora|\\W*$|\\s*[,;:.!)])`,
  "gi",
);
const ARE_IN_STOCK = new RegExp(
  `^(?:[\\s,§]|\\band\\b|\\by\\b|${COUNT})*${ARE}(?: ${FILLER})* ${IN_STOCK}\\b`,
  "i",
);

function findStockCounts(reply: Parsed): StockCount[] {
  const text = mask(mask(reply.text, reply.products), reply.amounts, "¤");
  const counts: StockCount[] = [];
  const read = (
    pattern: RegExp,
    exactness: (before: string, after: string, count: number) => boolean | null,
  ) => {
    for (const match of text.matchAll(pattern)) {
      const sentence = sentenceAt(reply, match.index);
      const before = text.slice(sentence?.start ?? 0, match.index);
      const end = match.index + match[0].length;
      const count = toCount(match[1]);
      const exact = exactness(before, text.slice(end, sentence?.end), count);
      if (exact === null || NEGATED.test(before)) continue;
      const product = reply.products.find((p) => p.start >= match.index && p.end <= end);
      counts.push({ count, exact, position: match.index, product });
    }
  };
  // "Two are in stock: the lamp and the lantern" counts products, not units.
  const countsProducts = (after: string, count: number) =>
    after.split(":")[1]?.match(/§+/g)?.length === count;
  const named = new Set(reply.products.map(({ sku }) => sku)).size;
  read(DIRECT, (before, after, count) =>
    countsProducts(after, count) ? null : !ALL_OF.test(before),
  );
  read(UNITS, (before, after) => (ALL_OF.test(before) || IN_ORDER.test(after) ? null : true));
  read(LABEL, () => true);
  read(QUEDAN, () => true);
  // "We have two. The lamp is small, and the lantern is big" counts products too.
  read(WE_HAVE_COUNT, (_before, _after, count) => (count > 0 && count === named ? null : true));
  if (named <= 1) {
    read(NOUN, (before, after, count) =>
      countsProducts(after, count) ? null : !ALL_OF.test(before),
    );
  }
  read(OF_PRODUCT, (before, after) => {
    if (ARE_IN_STOCK.test(after) && !WE_HAVE.test(before)) return false;
    return WE_HAVE.test(before) && !IN_ORDER.test(after) ? true : null;
  });
  return counts;
}

/** Without a product next to it, a count is about the last sentence that named one. */
function ownersOf({ product, position }: StockCount, reply: Parsed): ProductMention[] {
  if (product) return [product];
  const sentence = sentenceAt(reply, position);
  if (hasSharedName(reply.text.slice(sentence?.start ?? 0, position))) return reply.products;
  const last = reply.products.findLast(({ start }) => start < position) ?? reply.products[0];
  if (!last) return [];
  const home = sentenceAt(reply, last.start);
  return reply.products.filter((p) => p.start <= last.start && sentenceAt(reply, p.start) === home);
}

export function checkStock(reply: Parsed, facts: Facts): StockProblem[] {
  const problems = new Map<string, StockProblem>();
  for (const stockCount of findStockCounts(reply)) {
    const { count, exact } = stockCount;
    const owners = ownersOf(stockCount, reply);
    const known = owners.length > 0 ? owners.map(({ sku }) => sku) : [...facts.stock.keys()];
    const isRight = known.some((sku) => {
      const available = facts.stock.get(sku);
      return available !== undefined && (exact ? available === count : available >= count);
    });
    if (isRight) continue;
    const names = owners.map(({ start, end }) => reply.text.slice(start, end)).join(" or ");
    const detail = `The latest stock check${names && ` for ${names}`} did not return ${count} units.`;
    problems.set(detail, { kind: "wrong_stock", detail });
  }
  return [...problems.values()];
}
