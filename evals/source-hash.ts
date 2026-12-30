import { createHash } from "node:crypto";
import { globSync, readFileSync } from "node:fs";

/** Identifies the code and the cases behind a result, even before they are committed. */
export function sourceHash(root: URL): string {
  const files = globSync(["src/*.ts", "evals/*.ts"], { cwd: root });
  const names = files.map((file) => file.replaceAll("\\", "/")).sort();
  const hash = createHash("sha256");
  for (const name of names) hash.update(`${name}\n${readFileSync(new URL(name, root), "utf8")}`);
  return hash.digest("hex").slice(0, 10);
}
