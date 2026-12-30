/** Stops new API calls once the runs have cost this much. Calls already in flight still finish. */
export class SpendingLimit {
  readonly #maxUsd: number;
  #spentUsd = 0;

  constructor(maxUsd: string) {
    this.#maxUsd = Number(maxUsd);
    if (!Number.isFinite(this.#maxUsd) || this.#maxUsd <= 0) {
      throw new Error(`--max-cost must be a number of dollars such as 3, not "${maxUsd}".`);
    }
  }

  get spentUsd(): number {
    return this.#spentUsd;
  }

  add(usd: number): void {
    this.#spentUsd += usd;
  }

  /** Call it before every request. */
  check(): void {
    if (this.#spentUsd >= this.#maxUsd) {
      throw new Error(`The $${this.#maxUsd} spending limit was reached.`);
    }
  }
}
