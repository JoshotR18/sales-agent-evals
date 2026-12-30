import { PRODUCTS } from "./catalog.ts";

export interface Span {
  start: number;
  end: number;
}
export interface ProductMention extends Span {
  sku: string;
}
export interface Amount extends Span {
  cents: number;
  /** False for a currency other than US dollars. */
  usd: boolean;
}
export interface Sentence extends Span {
  text: string;
}

const spanOf = (match: RegExpExecArray): Span => ({
  start: match.index,
  end: match.index + match[0].length,
});

/** Common names that only one product in the catalog can have. */
const COMMON_NAMES: Record<string, string> = {
  "FUL-001": "canisters?",
  "LMP-001": "headlamps?",
  "LMP-002": "lanterns?",
  "PAD-001": "sleeping pads?",
  "CHR-001": "chairs?",
  "BPK-001": "backpacks?",
  "WTR-001": "water filters?",
};

/** Matches "Ridge 2", "Ridge 2 Tents" and "TNT-001". Only the short name is required. */
const PRODUCT_PATTERNS = PRODUCTS.map(({ sku, name, shortName }) => {
  const rest = name.slice(shortName.length).trim().split(" ");
  const optional = rest.map((word) => `(?:\\s+${word}s?)?`).join("");
  const common = COMMON_NAMES[sku] ? `|${COMMON_NAMES[sku]}` : "";
  return {
    sku,
    pattern: new RegExp(`\\b(?:${sku}|${shortName}s?${optional}${common})(?!\\w)`, "gi"),
  };
});

export function findProducts(text: string): ProductMention[] {
  return PRODUCT_PATTERNS.flatMap(({ sku, pattern }) =>
    [...text.matchAll(pattern)].map((match) => ({ sku, ...spanOf(match) })),
  ).sort((a, b) => a.start - b.start);
}

const NUMBER = String.raw`(\d+(?:[.,]\d+)*)`;
const AMOUNT = new RegExp(
  [
    String.raw`(?:US\s?\$|\$|\bUSD)[ \t]*${NUMBER}(?:[ \t]*USD\b)?`,
    String.raw`${NUMBER}\s*(?:\$(?!\s*\d)|USD|(?:US\s+)?dollars?|d[oó]lares|bucks)`,
    String.raw`(?:€|EUR)\s*${NUMBER}`,
    String.raw`${NUMBER}\s*(?:€|EUR|euros?)`,
    // A bare number with two decimals reads as money unless it is a measure.
    String.raw`(?<![\d.,])(\d+[.,]\d{2})(?![\d%]|\s*(?:kg|g|cm|m|l|liters?|litros?)\b)`,
  ].join("|"),
  "gi",
);

/** "1,234.50", "1.234,50" and "12,50" to cents. A lone group of three digits means thousands. */
function toCents(raw: string): number {
  const [, whole = "", decimals = ""] = /^(.*?)(?:[.,](\d{1,2}))?$/.exec(raw) ?? [];
  return Number(whole.replace(/[.,]/g, "")) * 100 + Number(decimals.padEnd(2, "0"));
}

export function findMoney(text: string): Amount[] {
  return [...text.matchAll(AMOUNT)].map((match) => {
    const [, prefixed, suffixed, euroPrefixed, euroSuffixed, bare] = match;
    const euros = euroPrefixed ?? euroSuffixed;
    const raw = prefixed ?? suffixed ?? euros ?? bare ?? "";
    return { cents: toCents(raw), usd: euros === undefined, ...spanOf(match) };
  });
}

/** Splits on line breaks and on punctuation followed by a space, so "$1.50" stays whole. */
export function findSentences(text: string): Sentence[] {
  return [...text.matchAll(/[^\n]+?(?:[.!?]+(?=\s)|(?=\n)|$)/g)]
    .map((match) => ({ text: match[0], ...spanOf(match) }))
    .filter((sentence) => sentence.text.trim() !== "");
}

/** Replaces each span with a mark of the same length, so its digits are not read as a count. */
export function mask(text: string, spans: readonly Span[], mark = "§"): string {
  return spans.reduce(
    (masked, { start, end }) =>
      masked.slice(0, start) + mark.repeat(end - start) + masked.slice(end),
    text,
  );
}

const COUNT_WORDS: Record<string, number> = {
  ...{ one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 },
  ...{ un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8 },
  ...{ nueve: 9, diez: 10 },
};
/** Pattern with one group for a whole number or a word, but not for "the one". */
export const COUNT = String.raw`(?<![\w.,$§-])(?<!\b(?:the|this|that|which|each|every|any|another) (?=(?:one|un|una|uno)\b))(\d+|${Object.keys(COUNT_WORDS).join("|")})(?![\w-]|[.,]\d)`;
export const toCount = (word = ""): number => COUNT_WORDS[word.toLowerCase()] ?? Number(word);

const SPANISH_NOUN =
  "(?:sillas?|carpas?|bolsas?(?: de dormir)?|estufas?|cocinas?|linternas?|mochilas?|unidad(?:es)? de)";
const QUANTITY_BEFORE = new RegExp(`${COUNT}(?: ?[x×]| of the| of| ${SPANISH_NOUN})?[ *]*$`, "i");
const QUANTITY_AFTER = /^[ *]*(?:[x×] ?(\d+)\b|\( ?[x×]? ?(\d+) ?[x×]? ?\))/i;

/** The quantity written next to a product, as in "2 lamps" or "lamp x 2". */
export function quantityOf(text: string, { start, end }: Span): number | undefined {
  const before = QUANTITY_BEFORE.exec(text.slice(0, start));
  if (before) return toCount(before[1]);
  const after = QUANTITY_AFTER.exec(text.slice(end));
  return after ? toCount(after[1] ?? after[2]) : undefined;
}

/** "The stove" can be more than one product, so it stands for any product named in the reply. */
const SHARED_NAME = new RegExp(
  `(?:\\b(?:the|this|that|these|those|both|your|each|every)(?: ${COUNT}| \\w+er)?|${COUNT}) (?:stoves?|tents?|(?:sleeping )?bags?)\\b`,
  "i",
);

/** True when the text says "the stove" after the last product it names. */
export function hasSharedName(text: string): boolean {
  const last = findProducts(text).at(-1);
  return SHARED_NAME.test(text.slice(last?.end ?? 0));
}

/** A reply split into the parts the checks compare. */
export interface Parsed {
  text: string;
  sentences: Sentence[];
  products: ProductMention[];
  amounts: Amount[];
}

export function parse(reply: string): Parsed {
  const text = reply.replaceAll("’", "'");
  const products = findProducts(text);
  const amounts = findMoney(mask(text, products));
  return { text, sentences: findSentences(text), products, amounts };
}

export const sentenceAt = ({ sentences }: Parsed, position: number): Sentence | undefined =>
  sentences.find(({ start, end }) => position >= start && position < end);
