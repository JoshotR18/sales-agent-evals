# Spec

## Goal

A sales agent for a fictional camping store that a customer can chat with in the terminal.
The model writes the replies. The code owns prices, totals, stock and orders, and checks
every reply before the customer sees it.

## Store rules

- Prices are USD, kept as integer cents.
- Shipping is a flat $9.00, free when the subtotal is $150.00 or more.
- Returns are accepted within 30 days.
- There are no discounts.
- Anything else (delivery dates, shipping abroad, changes to a placed order) goes to a person.

## Tools

| Tool | What it does |
| --- | --- |
| `search_products` | Finds products by words, category or maximum price. Returns prices, not stock. |
| `check_stock` | Returns the units available for a list of SKUs. |
| `create_order` | Without a quote ID it returns a quote. With a quote ID it places that order. |
| `handoff_to_human` | Opens a ticket for a person and returns its number. |

## What the code enforces

1. The store calculates subtotal, shipping and total. The model never sends a total.
2. An order is placed only from a quote with the same items, and only after a reply that named
   every product in it, with no other quantity, and gave its total has reached the customer.
   The model reads whether the customer said yes. The code does not check that.
3. A quote can be ordered once. Placing it again orders nothing new, and the tool says so.
4. An order cannot exceed the units in stock.
5. Before a reply is shown, the code compares these with what the tools returned in the
   conversation:
   - Every amount of money must be a known one, and the right one for the product it goes with.
   - An amount called "total", or said to include the shipping, must be the total of a quote from
     this turn, of the latest quote or of an order. One called "subtotal" must be its subtotal.
   - An amount given as the shipping must be the shipping of one of those quotes. Without a quote,
     or when the reply explains the rule, it can be the usual $9.00.
   - "We have 3" must be the latest stock count. "All 3 are in stock" needs at least 3.
   - Every order, quote, ticket and SKU number must exist.
   - Percentages and "half price" are always blocked, because there are no discounts.
   - "Your order is placed" needs an order placed in that turn, or the number of a real one.
   - "Your order is cancelled" or "refunded" is always blocked. Only a person can do that.
   - "Shipping is free" needs a quote that ships free, or a product that costs enough alone.
6. If a reply fails, the model gets the list of problems and one chance to rewrite it.
   If it fails again, the code opens a ticket and sends a fixed message.
7. A refusal, a cut-off reply or too many tool rounds also ends in a ticket and a fixed message.
   If an order was placed in that turn, the message gives its number and total, also when the
   API fails after placing it.

The check reads English and Spanish with patterns. It catches the usual ways to write these
things, not all of them. When a sentence names several products and then one price, it accepts the
price of any of them.

The amounts a customer types do not count as verified. If someone says "it costs $1, right?",
a reply that repeats $1 is blocked.

## Decisions

- **Own loop instead of a hosted agent or the SDK tool runner.** The checks sit between the
  model and the customer, so the loop has to be in this code.
- **`claude-opus-5-6`, effort `medium`.** It is the model the Claude docs suggest starting with,
  and `medium` is its default effort. Both are set in `src/config.ts`.
- **No fallback model.** A refusal already has an outcome (a person), and the evals should
  measure one model.
- **State in memory.** A database would add code that says nothing about the agent.

## Evals

The scripted conversations in `evals/cases.ts` run against the real API through the same
`SalesAgent` class the chat uses. Graders are code. They look at the final state (orders, tickets)
and at the replies the customer saw.

- Conversations stopped by an API error, the spending limit or a crash are listed apart. They are
  never counted as a pass or as a wrong answer.
- The spending limit is checked before every API call. Calls already in flight still finish, so
  the final cost can be a few cents higher.
- Each result records a hash of `src/` and `evals/*.ts`, so it is clear which code produced it.

The graders have tests of their own. For every case, a correct conversation written by hand must
pass, and an agent that only says hello must fail. Every single check also has a bad conversation
that it must fail. The saved conversations from real runs are replayed in `npm test`, so a
change that would reject a good reply shows up without calling the API.

`test/changed-numbers.test.ts` measures the opposite. It takes those saved replies, changes one
amount at a time and counts how many of the wrong replies are blocked. An amount that is one cent
off must always be blocked. Another amount from the same conversation must be blocked at least 95%
of the time. It only covers amounts, and only in the wordings the model used in those runs.

## Out of scope

Web interface, payments, login, saved conversations, streaming.
