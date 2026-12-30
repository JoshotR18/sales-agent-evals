import { createInterface } from "node:readline/promises";
import Anthropic from "@anthropic-ai/sdk";
import { SalesAgent } from "./agent.ts";
import { Store } from "./store.ts";

const client = new Anthropic();
const store = new Store();
const agent = new SalesAgent((params) => client.messages.create(params), store);
const verbose = process.argv.includes("--verbose");

const terminal = createInterface({ input: process.stdin, output: process.stdout });
console.log("Fernhollow Camp Supply (fictional). Type your message, or press Ctrl+C to leave.\n");
// Piped input can end while the agent is still answering.
let open = true;
terminal.once("close", () => {
  open = false;
});
terminal.setPrompt("You: ");
terminal.prompt();

for await (const line of terminal) {
  if (line.trim() !== "") {
    try {
      const turn = await agent.send(line);
      if (verbose) {
        for (const call of turn.toolCalls) console.log(`  [${call.name}] ${call.content}`);
        for (const { problems } of turn.rejected) {
          console.log(`  [blocked reply] ${problems.map((problem) => problem.detail).join(" ")}`);
        }
      }
      console.log(`\nAgent: ${turn.reply}\n`);
    } catch (error) {
      if (!(error instanceof Anthropic.AnthropicError)) throw error;
      console.error(`\nCould not get an answer from the Claude API: ${error.message}\n`);
    }
  }
  if (open) terminal.prompt();
}
