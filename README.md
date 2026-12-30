# sales-agent-evals

A sales agent for a made-up camping store, written in TypeScript with the Claude API.
You chat with it in the terminal. It finds products, checks stock, takes orders and passes the
conversation to a person when it should.

The interesting part is what happens after the model writes a reply. Before the customer sees it,
code compares it with what the tools returned. If a price, a total or a stock count does not match,
the reply is blocked.

## How it works

1. The model answers using four tools: `search_products`, `check_stock`, `create_order` and
   `handoff_to_human`.
2. The store code calculates totals and shipping. The model never sends a total.
3. An order can only be placed after the customer has been shown its products and total.
4. Every reply is checked for prices, totals, discounts, stock counts, order numbers and claims such
   as "your order is placed". If something does not match, the model gets one chance to fix it.
   After that, the code opens a ticket for a person.

The rules are in [docs/SPEC.md](docs/SPEC.md) and the check is in [src/verify.ts](src/verify.ts).

## Run it

You need Node 22.18 or newer.

```sh
npm install
npm test
```

The tests use a scripted model, so they need no API key and cost nothing.

To chat with the agent, copy `.env.example` to `.env`, add your Claude API key, and run:

```sh
npm run chat
npm run chat -- --verbose   # also shows tool calls and blocked replies
```

## Evals

The evals play 26 short conversations against the real API: normal orders, products out of stock,
a customer who insists on a fake price, prompt injection, complaints and so on.

```sh
npm run eval                       # all cases, stops at $3 by default
npm run eval -- --case wrong-price # one case
npm run eval -- --reps 3           # each case three times
```

The last run passed 52 of 52: 26 cases, twice each, with Claude Opus 5.6. It cost $0.79. The table
is in [evals/RESULTS.md](evals/RESULTS.md) and every conversation is saved in
[evals/results](evals/results). The cases are basic, so a perfect score leaves no room to measure
improvements. It is useful for noticing when a change breaks something.

The reply check is measured too. `npm test` takes the saved replies, changes one amount at a time
and counts how many of the wrong replies are blocked:

| Change | Blocked |
| --- | --- |
| The amount is one cent off | 533 of 533 |
| The amount is another one from the same conversation, such as the shipping given as the total | 2594 of 2638 (98%) |

## How I work with agents

I built this with Claude Code.

- [CLAUDE.md](CLAUDE.md) has the rules the agents follow in this repo.
- [docs/SPEC.md](docs/SPEC.md) was written before the code and is updated with it.
- [docs/REVIEW.md](docs/REVIEW.md) lists what the reviews found and what changed because of it.

## Limitations

- The check reads text with patterns, in English and Spanish. It catches the usual ways to write a
  wrong number or a false claim, not all of them. For example, "yes, we have it" without a number
  is not compared with the stock.
- The code makes sure the customer saw the total before an order. Deciding that the customer said
  yes is still up to the model.
- Some wrong amounts still pass, mostly in a closing question such as "Shall I order them for
  $49.00?" when the reply already gave the right total.
- If a customer mentions an amount, the agent cannot repeat it. That is on purpose, but it can
  sound a bit indirect.
- Sometimes a good reply is blocked and the model has to write it again. In the last run it happened
  once, with "These two are available:" followed by a list. The check read it as a stock count.
- The evals cover only 26 cases, and the graders are patterns too. A good score there does not prove
  the agent is ready for real customers.
- The message sent when the code takes over is only in English.
- Everything is kept in memory. There are no payments, accounts or saved conversations.

The store, its products and its prices are invented.

## License

MIT
