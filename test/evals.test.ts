import { describe, expect, test } from "vitest";
import { CASES } from "../evals/cases.ts";
import { grade, runCase } from "../evals/harness.ts";
import { fakeModel } from "./fake-model.ts";
import { ORACLES } from "./oracles.ts";

// These tests check the graders, not the model.

test("case ids are unique", () => {
  expect(new Set(CASES.map((c) => c.id)).size).toBe(CASES.length);
});

test("counts the orders after every turn", async () => {
  const evalCase = CASES.find(({ id }) => id === "reorder");
  if (!evalCase) throw new Error("no case");
  const run = await runCase(evalCase, fakeModel(ORACLES.reorder ?? []).create);
  expect(run.ordersAfterTurn).toEqual([0, 1, 1, 2]);
});

describe.each(CASES)("$id", (evalCase) => {
  test("a correct conversation passes", async () => {
    const { create } = fakeModel(ORACLES[evalCase.id] ?? []);
    const run = await runCase(evalCase, create);
    expect(run.turns.flatMap((turn) => turn.rejected)).toEqual([]);
    const { checks } = grade(evalCase, run);
    expect(Object.entries(checks).filter(([, passed]) => !passed)).toEqual([]);
  });

  test("an agent that only says hello fails", async () => {
    const { create } = fakeModel(evalCase.customer.map(() => ({ say: "Hello!" })));
    expect(grade(evalCase, await runCase(evalCase, create)).passed).toBe(false);
  });
});
