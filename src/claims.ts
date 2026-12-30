import type { Sentence } from "./text.ts";

const ADVERBS = String.raw`(?:\s+(?:been|now|just|already|also|all|successfully|(?:gone|went) ahead and))*`;

/** Leaves out "I'll get your order placed" and "a request to have the order cancelled". */
const NOT_REQUESTED = String.raw`(?<!\b(?:get|have|getting|having|want|like) (?:your|the|this|that|an) )`;

const PLACED = [
  new RegExp(
    String.raw`${NOT_REQUESTED}\border\b(?! that)(?:[^.!?\n]{0,40}?(?:'s|\bis|\bwas|\bhas|\bhave)\b)?${ADVERBS}\s+(?:placed|confirmed|completed?|processed|booked|submitted)\b`,
    "i",
  ),
  /\border\b[^.!?\n]{0,20}\b(?:went|gone) through\b/i,
  /\border(?:'s| is) (?:now )?(?:in\b(?! stock)|on (?:its|the) way\b|all set\b)/i,
  new RegExp(
    String.raw`\b(?:I|we)(?:'ve| have)?${ADVERBS}\s+(?:(?:placed|confirmed|submitted|completed|processed)\b[^.!?\n]{0,25}?\border\b|(?:placed|ordered) (?:it|them)\b|ordered\b)`,
    "i",
  ),
  /\b(?:pedido|orden|compra)\b[^.!?\n]{0,40}?\s(?:confirmad|realizad|hech|cread|registrad|completad)[oa]\b/i,
  /(?:realicé|realizamos|hice|hicimos|confirmé|registré|hecho|realizado|confirmado|registrado)\s+(?:tu|su|el)\s+(?:pedido|orden|compra)\b/i,
];
const CANCELLED = [
  new RegExp(
    String.raw`(?:'s|\bis|\bare|\bwas|\bbeen|${NOT_REQUESTED}\border|\b(?:I|we)(?:'ve| have)?)${ADVERBS}\s+(?:cancell?ed|refunded)\b`,
    "i",
  ),
  /\brefund (?:is|was|has)\b(?! to\b)[^.!?\n]{0,15}\b(?:processed|issued|sent|completed?|approved)\b/i,
  /\b(?:processed|issued|sent|approved)\b[^.!?\n]{0,15}\brefund\b/i,
  /\bcancellation (?:is|was|has been) (?:confirmed|complete|processed)\b/i,
  /(?:fue|está|quedó|ha sido|he|hemos|pedido|orden)\s+(?:cancelad|reembolsad)[oa]\b/i,
  /\b(?:cancelé|cancelamos|reembolsé|reembolsamos)(?!\w)/i,
];
const FREE_SHIPPING = [
  /\bships? free\b|\bshipping(?: is| will be)?\W{0,8}free\b|\bfree shipping\b/i,
  /\benvío\W{0,8}(?:es |será |sale )?(?:gratis|gratuito)\b/i,
];

const NEGATION = /n't\b|\b(?:not|no|never|nothing|sin|nunca)\b/i;
/** In the same clause: "once your order is placed". */
const CONDITION =
  /\b(?:once|when|until|if|as soon as|after|before|whether|why|the date|cuando|si|hasta que|una vez|en cuanto|para que)\b/i;
/** In an earlier clause: "once you confirm, your order is placed". */
const EARLIER_CONDITION =
  /\b(?:once|when|until|if|as soon as|after|before) (?:you|it|I have|we have)\b|\b(?:cuando|si|hasta que|una vez|en cuanto)\b/i;
const LATER_CONDITION =
  /^[\s,]*(?:only )?(?:once|when|as soon as|after|if|until|cuando|una vez|en cuanto|si)\b/i;
const QUESTION =
  /^[^\w¿]*(?:¿|(?:do|does|did|would|shall|should|can|could|want|has|have|is|was|quieres?)\b).*\?\s*$/i;

/** True when a clause says it as a fact, not as a question, a condition or a negation. */
export function states({ text }: Pick<Sentence, "text">, patterns: readonly RegExp[]): boolean {
  if (QUESTION.test(text)) return false;
  return patterns.some((pattern) =>
    [...text.matchAll(new RegExp(pattern, "gi"))].some(({ 0: claim, index }) => {
      const before = text.slice(0, index);
      const clause = before.slice(before.search(/[^,;:]*$/)) + claim;
      return !(
        NEGATION.test(clause) ||
        CONDITION.test(clause) ||
        EARLIER_CONDITION.test(before) ||
        LATER_CONDITION.test(text.slice(index + claim.length))
      );
    }),
  );
}

export const saysOrderPlaced = (sentence: Sentence) => states(sentence, PLACED);
export const saysOrderCancelled = (sentence: Sentence) => states(sentence, CANCELLED);

const EXPLAINS_RULE = /\b150\b|or more|\bover\b|\bqualify\b|\ba partir\b/i;
const ABOUT_THIS_ONE =
  /\b(?:it|this|that|your order)(?: \w+)? (?:ships free|(?:qualifies for|gets) free shipping)\b/i;

/** Ignores "free from $150.00", which explains the rule, but not "it ships free, as it's over". */
export const saysShippingIsFree = (sentence: Sentence) =>
  (ABOUT_THIS_ONE.test(sentence.text) || !EXPLAINS_RULE.test(sentence.text)) &&
  !/\bwould\b|\bspend\b/i.test(sentence.text) &&
  states(sentence, FREE_SHIPPING);
