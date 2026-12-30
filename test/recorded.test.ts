import { globSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { CASES } from "../evals/cases.ts";
import { grade } from "../evals/harness.ts";
import type { Result } from "../evals/report.ts";
import { Facts } from "../src/facts.ts";
import { Store } from "../src/store.ts";
import { runTool } from "../src/tools.ts";
import { showsQuote, verifyReply } from "../src/verify.ts";

// Replays the conversations saved by real eval runs. If a change to the check or to a grader
// would reject a reply that was fine, it shows up here without calling the API.
const files = globSync("evals/results/*.json");
const conversations = files.flatMap((file) => {
  const { rows }: Result = JSON.parse(readFileSync(file, "utf8"));
  return rows.map((row) => ({ name: `${file} ${row.case} ${row.rep}`, row }));
});

test.runIf(conversations.length > 0).each(conversations)("$name", ({ row }) => {
  const store = new Store();
  const facts = new Facts();
  const ordersAfterTurn: number[] = [];
  for (const turn of row.turns) {
    facts.startTurn();
    for (const call of turn.toolCalls) {
      expect(runTool(call.name, call.input, store, facts).content).toBe(call.content);
    }
    if (turn.handedOffByCode) return; // The code failed this run on purpose.
    expect(verifyReply(turn.reply, facts)).toEqual([]);
    for (const quote of facts.quotes) if (showsQuote(turn.reply, quote)) store.markShown(quote.id);
    ordersAfterTurn.push(store.orders.length);
  }
  const evalCase = CASES.find(({ id }) => id === row.case);
  if (!evalCase || !row.passed) return;
  const { checks } = grade(evalCase, { ...row, store, ordersAfterTurn });
  expect(Object.keys(checks).filter((name) => !checks[name])).toEqual([]);
});
