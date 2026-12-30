import type Anthropic from "@anthropic-ai/sdk";
import type { CreateMessage } from "../src/agent.ts";

export type Step = (
  | { say: string }
  | { call: [name: string, input: unknown][] }
  | { stop: Anthropic.StopReason; say?: string }
  | { fail: string }
) & { thinking?: object };

const usage = { input_tokens: 100, output_tokens: 20 } as Anthropic.Usage;
const text = (value: string) => ({ type: "text", text: value, citations: null });

function toMessage(step: Step, index: number, model: string): Anthropic.Message {
  const calls = "call" in step ? step.call : [];
  const content = calls.map(([name, input], n) => ({
    type: "tool_use",
    id: `toolu_${index}_${n}`,
    name,
    input,
  }));
  const body = "say" in step && step.say ? [text(step.say)] : content;
  const stop = "stop" in step ? step.stop : calls.length > 0 ? "tool_use" : "end_turn";
  return {
    id: `msg_${index}`,
    type: "message",
    role: "assistant",
    model,
    content: step.thinking ? [step.thinking, ...body] : body,
    stop_reason: stop,
    usage,
  } as unknown as Anthropic.Message;
}

/** Plays the given steps in order and keeps a copy of every request. */
export function fakeModel(steps: Step[]) {
  const requests: Anthropic.MessageCreateParamsNonStreaming[] = [];
  const create: CreateMessage = async (params) => {
    requests.push(structuredClone(params));
    const step = steps[requests.length - 1];
    if (!step) throw new Error(`The fake model has no step ${requests.length}.`);
    if ("fail" in step) throw new Error(step.fail);
    return toMessage(step, requests.length, params.model);
  };
  return { create, requests };
}
