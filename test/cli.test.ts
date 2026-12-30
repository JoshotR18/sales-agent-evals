import { spawnSync } from "node:child_process";
import { expect, test } from "vitest";

test("the chat ends cleanly when its input is piped and the API cannot be reached", () => {
  const { status, stderr } = spawnSync(process.execPath, ["src/cli.ts"], {
    input: "Hi\n",
    encoding: "utf8",
    // Port 9 refuses connections, so this never leaves the computer.
    env: { ...process.env, ANTHROPIC_API_KEY: "test", ANTHROPIC_BASE_URL: "http://127.0.0.1:9" },
  });
  expect(stderr).toContain("Could not get an answer from the Claude API");
  expect(stderr).not.toContain("ERR_USE_AFTER_CLOSE");
  expect(status).toBe(0);
}, 30_000);
