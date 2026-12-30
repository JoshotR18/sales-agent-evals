import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import Anthropic from "@anthropic-ai/sdk";
import { EFFORT, MODEL } from "../src/config.ts";
import { CASES } from "./cases.ts";
import { runJob } from "./job.ts";
import { type Result, renderReport } from "./report.ts";
import { sourceHash } from "./source-hash.ts";
import { SpendingLimit } from "./spending.ts";

const { values } = parseArgs({
  options: {
    case: { type: "string" },
    reps: { type: "string", default: "1" },
    concurrency: { type: "string", default: "8" },
    "max-cost": { type: "string", default: "3" },
  },
});
function wholeNumber(name: "reps" | "concurrency"): number {
  const value = Number(values[name]);
  if (Number.isInteger(value) && value > 0) return value;
  throw new Error(`--${name} must be a whole number above 0, not "${values[name]}".`);
}
const reps = wholeNumber("reps");
const concurrency = wholeNumber("concurrency");
const limit = new SpendingLimit(values["max-cost"]);
const cases = values.case ? CASES.filter(({ id }) => id === values.case) : CASES;
if (cases.length === 0) {
  throw new Error(`No case "${values.case}". Cases: ${CASES.map(({ id }) => id).join(", ")}`);
}

const root = new URL("..", import.meta.url);
const lock = JSON.parse(readFileSync(new URL("package-lock.json", root), "utf8"));
const date = new Date().toISOString();
const code = sourceHash(root);
const rows: Result["rows"] = [];
const unscored: Result["unscored"] = [];

// The SDK retries rate limits and server errors on its own.
const client = new Anthropic({ timeout: 90_000, maxRetries: 4 });
// Every case once, then every case again, so a run that stops early still covers them all.
const jobs = Array.from({ length: reps }, (_, index) => index + 1).flatMap((rep) =>
  cases.map((evalCase) => ({ evalCase, rep })),
);

async function worker(): Promise<void> {
  for (let job = jobs.shift(); job; job = jobs.shift()) {
    const { evalCase, rep } = job;
    const result = await runJob(evalCase, rep, (params) => client.messages.create(params), limit);
    const name = `${evalCase.id} ${rep}`;
    if (result.row) {
      const { checks, passed } = result.row;
      const failed = Object.keys(checks).filter((check) => !checks[check]);
      rows.push(result.row);
      console.log(`${passed ? "pass" : "FAIL"}  ${name}  ${failed.join(", ")}`);
    }
    if (result.unscored) {
      unscored.push(result.unscored);
      console.log(`${result.unscored.reason}  ${name}  ${result.unscored.message}`);
    }
  }
}
await Promise.all(Array.from({ length: concurrency }, worker));

const position = (id: string) => CASES.findIndex((evalCase) => evalCase.id === id);
rows.sort((a, b) => position(a.case) - position(b.case) || a.rep - b.rep);
const result: Result = {
  meta: {
    date,
    model: MODEL,
    effort: EFFORT,
    code,
    sdk: lock.packages["node_modules/@anthropic-ai/sdk"].version,
    node: process.version,
    reps,
    spentUsd: limit.spentUsd,
  },
  rows,
  unscored,
};

if (rows.length > 0) {
  mkdirSync(new URL("evals/results/", root), { recursive: true });
  const name = `${date.slice(0, 16).replace(":", "")}${values.case ? `-${values.case}` : ""}`;
  const file = new URL(`evals/results/${name}.json`, root);
  writeFileSync(file, `${JSON.stringify(result, null, 2)}\n`);
  if (!values.case) writeFileSync(new URL("evals/RESULTS.md", root), renderReport(result));
}
const passed = rows.filter((row) => row.passed).length;
console.log(
  `\n${passed} of ${rows.length} passed, ${unscored.length} not scored, $${limit.spentUsd.toFixed(3)}`,
);
process.exitCode = passed === cases.length * reps ? 0 : 1;
