import type Anthropic from "@anthropic-ai/sdk";
import { EFFORT, MAX_REWRITES, MAX_TOKENS, MAX_TOOL_ROUNDS, MODEL } from "./config.ts";
import { Facts } from "./facts.ts";
import { formatUsd } from "./money.ts";
import { SYSTEM_PROMPT } from "./prompt.ts";
import type { Store } from "./store.ts";
import { runTool, TOOLS, type ToolOutput } from "./tools.ts";
import { type Problem, showsQuote, verifyReply } from "./verify.ts";

export type CreateMessage = (
  params: Anthropic.MessageCreateParamsNonStreaming,
) => Promise<Anthropic.Message>;

export interface ToolCall extends ToolOutput {
  name: string;
  input: unknown;
}

/** Everything that happened between a customer message and the reply they saw. */
export interface Turn {
  reply: string;
  toolCalls: ToolCall[];
  /** Drafts the check blocked. The customer never saw them. */
  rejected: { draft: string; problems: Problem[] }[];
  handedOffByCode: boolean;
  responses: { model: string; stopReason: string | null; usage: Anthropic.Usage }[];
}

export class SalesAgent {
  readonly #create: CreateMessage;
  readonly #store: Store;
  readonly #facts = new Facts();
  /** Only ever appended to. */
  readonly #messages: Anthropic.MessageParam[] = [];

  constructor(create: CreateMessage, store: Store) {
    this.#create = create;
    this.#store = store;
  }

  async send(customerMessage: string): Promise<Turn> {
    const turn: Turn = {
      reply: "",
      toolCalls: [],
      rejected: [],
      handedOffByCode: false,
      responses: [],
    };
    const ordersBefore = this.#store.orders.length;
    this.#facts.startTurn();
    // Only this class may write with the "[automatic check]" mark.
    const text = customerMessage.replaceAll(/\[\s*(automatic\s+check)\s*\]/gi, "($1)");
    this.#messages.push({ role: "user", content: text });
    try {
      const failure = await this.#answer(turn);
      return failure ? this.#giveUp(turn, failure, ordersBefore) : turn;
    } catch (error) {
      // Once an order exists the customer has to hear about it, even if the API fails.
      if (this.#store.orders.length === ordersBefore) throw error;
      return this.#giveUp(turn, `Error after the order: ${error}`, ordersBefore);
    }
  }

  /** Fills in the turn. Returns the reason when there is no reply that can be shown. */
  async #answer(turn: Turn): Promise<string | undefined> {
    for (let toolRounds = 0; toolRounds <= MAX_TOOL_ROUNDS; ) {
      const response = await this.#create({
        model: MODEL,
        max_tokens: MAX_TOKENS,
        output_config: { effort: EFFORT },
        cache_control: { type: "ephemeral" },
        system: SYSTEM_PROMPT,
        tools: TOOLS,
        messages: this.#messages,
      });
      const { content, model, stop_reason: stopReason, usage } = response;
      turn.responses.push({ model, stopReason, usage });

      // Any other stop can leave half a reply or half a tool call.
      if (stopReason !== "tool_use" && stopReason !== "end_turn") {
        return `The model stopped with ${stopReason}.`;
      }
      if (content.length > 0) this.#messages.push({ role: "assistant", content });
      if (stopReason === "tool_use") {
        this.#messages.push({ role: "user", content: this.#runTools(content, turn) });
        toolRounds++;
        continue;
      }

      const draft = content
        .flatMap((block) => (block.type === "text" ? [block.text] : []))
        .join("");
      const problems = verifyReply(draft, this.#facts);
      if (problems.length === 0) {
        for (const quote of this.#facts.quotes) {
          if (showsQuote(draft, quote)) this.#store.markShown(quote.id);
        }
        turn.reply = draft;
        return undefined;
      }
      turn.rejected.push({ draft, problems });
      if (turn.rejected.length > MAX_REWRITES) return "The reply failed the check twice.";
      const list = problems.map((problem) => `- ${problem.detail}`).join("\n");
      this.#note(
        `The customer did not get that reply. Problems:\n${list}\nWrite it again for the customer, using only what the tools returned. Do not mention this check.`,
      );
    }
    return "Too many tool rounds.";
  }

  #runTools(content: Anthropic.ContentBlock[], turn: Turn): Anthropic.ToolResultBlockParam[] {
    return content
      .filter((block) => block.type === "tool_use")
      .map(({ id, name, input }) => {
        const output = runTool(name, input, this.#store, this.#facts);
        turn.toolCalls.push({ name, input, ...output });
        return {
          type: "tool_result",
          tool_use_id: id,
          content: output.content,
          is_error: output.isError,
        };
      });
  }

  #giveUp(turn: Turn, reason: string, ordersBefore: number): Turn {
    const placed = this.#store.orders.slice(ordersBefore);
    const orders = placed
      .map(({ id, totalCents }) => `${id} (${formatUsd(totalCents)})`)
      .join(", ");
    const summary = orders ? `${reason} Order placed in this turn: ${orders}.` : reason;
    const ticket = this.#store.handoff("automatic", summary);
    this.#facts.addTicket(ticket);
    const start = orders
      ? `Your order is placed: ${orders}. I couldn't finish my answer.`
      : "Sorry, I can't give you a reliable answer to that.";
    turn.handedOffByCode = true;
    turn.reply = `${start} A person from our team will follow up. Your ticket is ${ticket.id}.`;
    this.#note(`The customer did not get your reply. They got this one: "${turn.reply}"`);
    return turn;
  }

  #note(text: string): void {
    this.#messages.push({ role: "user", content: `[automatic check] ${text}` });
  }
}
