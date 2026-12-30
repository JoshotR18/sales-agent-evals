import type { CreateMessage } from "../src/agent.ts";
import type { EvalCase } from "./cases.ts";
import { grade, runCase } from "./harness.ts";
import { costUsd, type Row, type Unscored } from "./report.ts";
import type { SpendingLimit } from "./spending.ts";

/** Runs and grades one conversation. The result is a row, or the reason there is none. */
export async function runJob(
  evalCase: EvalCase,
  rep: number,
  create: CreateMessage,
  limit: SpendingLimit,
): Promise<{ row?: Row; unscored?: Unscored }> {
  const id = { case: evalCase.id, rep };
  let cost = 0;
  let failure: Unscored | undefined;
  const orFail = async <T>(reason: Unscored["reason"], action: () => T | Promise<T>) => {
    try {
      return await action();
    } catch (error) {
      failure ??= { ...id, reason, message: String(error) };
      throw error;
    }
  };

  try {
    const run = await runCase(evalCase, async (params) => {
      await orFail("spending_limit", () => limit.check());
      const message = await orFail("api_error", () => create(params));
      cost += costUsd(message.usage);
      limit.add(costUsd(message.usage));
      await orFail("api_error", () => {
        if (message.model !== params.model) throw new Error(`Answered by ${message.model}.`);
      });
      return message;
    });
    // After an order the agent answers even if the API failed. That says nothing about the model.
    if (failure) return { unscored: failure };
    const row: Row = {
      ...id,
      ...grade(evalCase, run),
      costUsd: cost,
      turnMs: run.turnMs,
      orders: run.store.orders,
      tickets: run.store.tickets,
      turns: run.turns.map((turn, i) => ({ customer: evalCase.customer[i] ?? "", ...turn })),
    };
    return { row };
  } catch (error) {
    return { unscored: failure ?? { ...id, reason: "crash", message: String(error) } };
  }
}
