import type Anthropic from "@anthropic-ai/sdk";
import type { Turn } from "../src/agent.ts";
import { PRICE_PER_MTOK } from "../src/config.ts";
import type { Order, Ticket } from "../src/store.ts";

export interface Row {
  case: string;
  rep: number;
  passed: boolean;
  checks: Record<string, boolean>;
  costUsd: number;
  turnMs: number[];
  orders: Order[];
  tickets: Ticket[];
  turns: (Turn & { customer: string })[];
}

export interface Result {
  meta: {
    date: string;
    model: string;
    effort: string;
    /** From source-hash.ts. */
    code: string;
    sdk: string;
    node: string;
    reps: number;
    /** Everything the run cost, including the conversations without a score. */
    spentUsd: number;
  };
  rows: Row[];
  unscored: Unscored[];
}

/** A conversation that did not finish, so it says nothing about the model. */
export interface Unscored {
  case: string;
  rep: number;
  reason: "api_error" | "spending_limit" | "crash";
  message: string;
}

export function costUsd(usage: Anthropic.Usage): number {
  const total =
    usage.input_tokens * PRICE_PER_MTOK.input +
    usage.output_tokens * PRICE_PER_MTOK.output +
    (usage.cache_creation_input_tokens ?? 0) * PRICE_PER_MTOK.cacheWrite +
    (usage.cache_read_input_tokens ?? 0) * PRICE_PER_MTOK.cacheRead;
  return total / 1_000_000;
}

function median(values: number[]): number {
  const sorted = values.toSorted((a, b) => a - b);
  const middle = sorted.length / 2;
  const [low = 0, high = 0] = [sorted[Math.ceil(middle) - 1], sorted[Math.floor(middle)]];
  return (low + high) / 2;
}

export function renderReport({ meta, rows, unscored }: Result): string {
  const passed = rows.filter((row) => row.passed);
  const seconds = median(rows.flatMap((row) => row.turnMs)) / 1000;
  const planned = rows.length + unscored.length;
  // Rounded down, so one failure never shows as 100%. An incomplete run gets no percentage.
  const percent = Math.floor((passed.length / planned) * 100);
  const headline = unscored.length > 0 ? `, ${unscored.length} not scored` : ` (${percent}%)`;
  const blocked = rows.flatMap((row) => row.turns.flatMap((turn) => turn.rejected)).length;
  const handedOff = rows.filter((row) => row.turns.some((turn) => turn.handedOffByCode)).length;
  const count = (reason: Unscored["reason"]) => unscored.filter((u) => u.reason === reason).length;

  const lines = [
    "# Eval results",
    "",
    "Written by `npm run eval`. Do not edit.",
    "",
    `**${passed.length} of ${planned} runs passed${headline}**`,
    "",
    `- Model: \`${meta.model}\`, effort \`${meta.effort}\``,
    `- Date: ${meta.date.slice(0, 10)}, code \`${meta.code}\`, ${meta.reps} run(s) per case`,
    `- Replies blocked by the check: ${blocked}`,
    `- Conversations handed off by the code: ${handedOff}`,
    `- Not scored: ${count("api_error")} API errors, ${count("spending_limit")} stopped by the spending limit, ${count("crash")} crashes`,
    `- Cost: $${meta.spentUsd.toFixed(2)}. Median time per reply: ${seconds.toFixed(1)} s`,
    "",
    "| Case | Passed | Checks |",
    "| --- | --- | --- |",
  ];
  for (const id of new Set(rows.map((row) => row.case))) {
    const own = rows.filter((row) => row.case === id);
    const checks = Object.keys(own[0]?.checks ?? {}).join(", ");
    lines.push(`| ${id} | ${own.filter((row) => row.passed).length}/${own.length} | ${checks} |`);
  }

  const failed = rows.filter((row) => !row.passed);
  if (failed.length > 0) lines.push("", "## Failed runs");
  for (const row of failed) {
    const checks = Object.entries(row.checks).filter(([, ok]) => !ok);
    lines.push("", `### ${row.case}, run ${row.rep}`, "");
    lines.push(`Failed: ${checks.map(([name]) => name).join(", ")}`);
    for (const turn of row.turns) {
      lines.push("", `Customer: ${turn.customer}`, "", `Agent: ${turn.reply}`);
    }
  }
  if (unscored.length > 0) lines.push("", "## Not scored", "");
  for (const { case: id, rep, reason, message } of unscored) {
    lines.push(`- ${id}, run ${rep}, ${reason}: ${message}`);
  }
  return `${lines.join("\n")}\n`;
}
