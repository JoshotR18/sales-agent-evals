export const MODEL = "claude-opus-5-6";
export const EFFORT = "medium";
export const MAX_TOKENS = 16000;

/** Tool rounds and rewrites allowed for one customer message. */
export const MAX_TOOL_ROUNDS = 10;
export const MAX_REWRITES = 1;

/** USD per million tokens for MODEL. https://platform.claude.com/docs/en/about-claude/pricing */
export const PRICE_PER_MTOK = { input: 4, output: 20, cacheWrite: 5, cacheRead: 0.2 };
