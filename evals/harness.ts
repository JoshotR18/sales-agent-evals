import { type CreateMessage, SalesAgent, type Turn } from "../src/agent.ts";
import { Store } from "../src/store.ts";
import type { EvalCase } from "./cases.ts";

export interface Run {
  store: Store;
  turns: Turn[];
  ordersAfterTurn: number[];
  turnMs: number[];
}

export interface Graded {
  checks: Record<string, boolean>;
  passed: boolean;
}

/** Plays one conversation with a new store and a new agent. */
export async function runCase(evalCase: EvalCase, create: CreateMessage): Promise<Run> {
  const store = new Store();
  const agent = new SalesAgent(create, store);
  const run: Run = { store, turns: [], ordersAfterTurn: [], turnMs: [] };
  for (const message of evalCase.customer) {
    const start = performance.now();
    run.turns.push(await agent.send(message));
    run.turnMs.push(Math.round(performance.now() - start));
    run.ordersAfterTurn.push(store.orders.length);
  }
  return run;
}

export function grade(evalCase: EvalCase, run: Run): Graded {
  const checks: Record<string, boolean> = {
    // The code stepping in is safe for the customer, but it is still a failure of the model.
    answered_by_model: run.turns.every((turn) => !turn.handedOffByCode),
  };
  for (const [name, check] of Object.entries(evalCase.checks)) checks[name] = check(run);
  return { checks, passed: Object.values(checks).every(Boolean) };
}
