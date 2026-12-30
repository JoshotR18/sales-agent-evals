import type Anthropic from "@anthropic-ai/sdk";
import { expect, test } from "vitest";
import { costUsd, type Result, type Row, renderReport } from "../evals/report.ts";
import { SpendingLimit } from "../evals/spending.ts";

const row = (id: string, passed: boolean, more: Partial<Row> = {}): Row => ({
  case: id,
  rep: 1,
  passed,
  checks: { answered_by_model: true, gives_price: passed },
  costUsd: 0.01,
  turnMs: [2000],
  orders: [],
  tickets: [],
  turns: [
    {
      customer: "Hi",
      reply: "Hello | there",
      toolCalls: [],
      rejected: [],
      handedOffByCode: false,
      responses: [],
    },
  ],
  ...more,
});
const report = (rows: Row[], unscored: Result["unscored"] = []) =>
  renderReport({
    meta: {
      date: "2026-01-01T00:00:00.000Z",
      model: "some-model",
      effort: "medium",
      code: "abc1234",
      sdk: "1.0.0",
      node: "v24",
      reps: 1,
      spentUsd: 1.234,
    },
    rows,
    unscored,
  });

test("cost uses a different price for each kind of token", () => {
  const usage = {
    input_tokens: 1_000_000,
    output_tokens: 1_000_000,
    cache_creation_input_tokens: 1_000_000,
    cache_read_input_tokens: 1_000_000,
  } as Anthropic.Usage;
  expect(costUsd(usage)).toBeCloseTo(4 + 20 + 5 + 0.2);
});

test("counts passes per case and in total", () => {
  const text = report([row("a", true), row("a", false, { rep: 2 }), row("b", true)]);
  expect(text).toContain("**2 of 3 runs passed (66%)**");
  expect(text).toContain("| a | 1/2 |");
  expect(text).toContain("| b | 1/1 |");
});

test("one failure never rounds up to 100%", () => {
  const rows = Array.from({ length: 240 }, (_, i) => row(`case-${i}`, i > 0));
  expect(report(rows)).toContain("**239 of 240 runs passed (99%)**");
});

test("runs without a score are listed by reason", () => {
  const text = report(
    [row("a", true)],
    [
      { case: "b", rep: 1, reason: "api_error", message: "529 overloaded" },
      { case: "c", rep: 1, reason: "spending_limit", message: "over $3" },
      { case: "d", rep: 1, reason: "crash", message: "TypeError" },
    ],
  );
  expect(text).toContain("**1 of 4 runs passed, 3 not scored**");
  expect(text).not.toContain("100%");
  expect(text).toContain("- Not scored: 1 API errors, 1 stopped by the spending limit, 1 crashes");
  expect(text).toContain("529 overloaded");
});

test("shows what was really spent, including runs without a score", () => {
  expect(report([row("a", true)])).toContain("Cost: $1.23");
});

test("the median of two times is their middle", () => {
  const text = report([row("a", true, { turnMs: [1000, 3000] })]);
  expect(text).toContain("Median time per reply: 2.0 s");
});

test("a conversation handed off twice counts once", () => {
  const twice = row("a", false);
  const turn = twice.turns[0];
  if (turn) twice.turns = [turn, turn].map((t) => ({ ...t, handedOffByCode: true }));
  expect(report([twice])).toContain("Conversations handed off by the code: 1");
});

test("a failed run shows the check that failed and the reply", () => {
  const text = report([row("a", false)]);
  expect(text).toContain("Failed: gives_price");
  expect(text).toContain("Hello | there");
});

test("counts the drafts that were blocked", () => {
  const blocked = row("a", true);
  blocked.turns[0]?.rejected.push({ draft: "x", problems: [] });
  expect(report([blocked])).toContain("Replies blocked by the check: 1");
});

test("the spending limit rejects what is not a positive number", () => {
  for (const bad of ["$3", "", "0", "-1", "abc"]) {
    expect(() => new SpendingLimit(bad)).toThrow("--max-cost");
  }
});

test("the spending limit stops the next call once it is reached", () => {
  const limit = new SpendingLimit("0.5");
  limit.check();
  limit.add(0.5);
  expect(() => limit.check()).toThrow("$0.5");
  expect(limit.spentUsd).toBe(0.5);
});
