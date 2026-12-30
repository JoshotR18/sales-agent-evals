# Rules for agents working in this repo

Read `docs/SPEC.md` first. If a change contradicts it, change the spec in the same diff and say why.

## Commands

- `npm test`, `npm run typecheck`, `npm run lint`: free, no API key. Run all three before saying a change is done.
- `npm run eval`: calls the real API and costs money. Ask first. `npm run eval -- --case <id>` runs one case.

## Rules

1. Money is integer cents. Only `src/store.ts` adds or multiplies it.
2. The model never decides a total, whether there is stock, or whether an order exists.
3. Write the failing test first, and watch it fail for the reason you expected.
4. If an eval fails, read the transcript before touching anything. Then fix the prompt, the tool or
   the code. Do not loosen `src/verify.ts` or a grader to turn a case green.
   If the grader was wrong, say so in `docs/REVIEW.md`.
5. Files in `evals/results/` are written by the runner. Never edit them by hand.
6. A new tool needs unit tests, at least one eval case, and a row in the spec.
7. The conversation history is append-only. Do not edit or remove earlier messages.
8. All data is made up. No real customers, companies, phone numbers or keys.
9. Docs are short and in plain English. No em dashes.

## Review

A change is reviewed by an agent that did not write it. Real findings go in `docs/REVIEW.md`
with what was wrong and how it was fixed. Do not add findings that did not happen.
