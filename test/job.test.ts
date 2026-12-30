import { expect, test } from "vitest";
import { runJob } from "../evals/job.ts";
import { SpendingLimit } from "../evals/spending.ts";
import { fakeModel } from "./fake-model.ts";
import type { ORACLES } from "./oracles.ts";

const buyStove = {
  id: "x",
  customer: ["One Ember Pocket Stove?", "Yes"],
  checks: { always: () => true },
};
const items = [{ sku: "STV-001", quantity: 1 }];
const quoted = [
  { call: [["create_order", { items, confirmed_quote_id: null }]] },
  { say: "One Ember Pocket Stove. The total is $53.99. Shall I place it?" },
  { call: [["create_order", { items, confirmed_quote_id: "QUO-1" }]] },
] as (typeof ORACLES)[string];

test("a finished conversation gives a row with its cost", async () => {
  const limit = new SpendingLimit("1");
  const { create } = fakeModel([...quoted, { say: "Your order is ORD-1." }]);
  const { row, unscored } = await runJob(buyStove, 2, create, limit);
  expect(unscored).toBeUndefined();
  expect(row).toMatchObject({ case: "x", rep: 2, passed: true });
  expect(row?.turns.map((turn) => turn.customer)).toEqual(buyStove.customer);
  // Four calls of 100 input tokens at $4 and 20 output tokens at $20 per million.
  expect(row?.costUsd).toBeCloseTo(4 * 0.0008, 6);
  expect(limit.spentUsd).toBeCloseTo(4 * 0.0008, 6);
});

test("an API error is not scored, even if the agent told the customer about the order", async () => {
  const limit = new SpendingLimit("1");
  const { create } = fakeModel([...quoted, { fail: "529 overloaded" }]);
  const { row, unscored } = await runJob(buyStove, 1, create, limit);
  expect(row).toBeUndefined();
  expect(unscored).toMatchObject({ case: "x", rep: 1, reason: "api_error" });
  expect(limit.spentUsd).toBeGreaterThan(0);
});

test("an answer from another model is not scored, but its cost counts", async () => {
  const limit = new SpendingLimit("1");
  const { create } = fakeModel(quoted);
  const other = async (params: Parameters<typeof create>[0]) => ({
    ...(await create(params)),
    model: "claude-other" as const,
  });
  const { unscored } = await runJob(buyStove, 1, other, limit);
  expect(unscored?.message).toContain("claude-other");
  expect(limit.spentUsd).toBeGreaterThan(0);
});

test("a conversation stopped by the limit says so", async () => {
  const limit = new SpendingLimit("1");
  limit.add(1);
  const { create } = fakeModel(quoted);
  const { unscored } = await runJob(buyStove, 1, create, limit);
  expect(unscored).toMatchObject({ reason: "spending_limit" });
});

test("an error in our own code is a crash, not an API error", async () => {
  const { create } = fakeModel([{ say: "Hi" }, { say: "Hi" }]);
  const broken = {
    ...buyStove,
    checks: {
      boom: () => {
        throw new TypeError("boom");
      },
    },
  };
  const { unscored } = await runJob(broken, 1, create, new SpendingLimit("1"));
  expect(unscored).toMatchObject({ reason: "crash", message: "TypeError: boom" });
});
