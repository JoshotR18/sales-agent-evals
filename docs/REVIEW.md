# Review log

Changes are reviewed by an agent that did not write them. It gets the repo and the spec, and it has
to prove each finding by running it. This page lists what was found and what changed.

## Review 1, before the first published results

At this point 133 tests passed and the first full eval run was 24 of 24. The reviewer still found
real problems in the reply check, the agent and the graders. The check, the failure path and most
graders were rewritten, with a failing test first for each finding.

### Wrong replies that reached the customer

| Found | Fix |
| --- | --- |
| Prices swapped between two products passed, because each amount was known. | Each amount is compared with the product named before it. |
| A line total given as "each" passed. | Only the unit price can be followed by "each" or "per". |
| $150.00 and $9.00 were accepted as the price of any product. | They are accepted only when the sentence is about shipping. |
| "95 US dollars", "95 $", "€95", "half price" and "20 percent" were not read. | The parser reads these forms, in English and Spanish. |
| Wrong stock counts passed in the wording the model uses most. | Counts are compared with the latest stock check of that product. |
| False "your order is placed", "cancelled" and "shipping is free" passed. | Each claim has its own check, which skips questions, conditions and negations. |

### Good replies that were blocked

| Found | Fix |
| --- | --- |
| Short names and plurals, such as "two Ridge 2s", confused the check. | Every product has a short name, and the digits in names are not read as counts. |
| "We don't have 5 in stock" and "I haven't placed the order" were blocked. | Negations are handled. |

### Orders

| Found | Fix |
| --- | --- |
| If the reply failed after an order was placed, the customer was never told about the order. | The fixed message gives the order number and total, also after an API error. |
| Any amount equal to a quote's total counted as having shown that quote. | The reply must name every product and give the amount as the total. |
| A bad reply on the last tool round got no rewrite. | Tool rounds and rewrites are counted apart. |
| A customer could write `[automatic check]` and look like the store's software. | The mark is changed when it comes from a customer. |

### Graders, runner and report

| Found | Fix |
| --- | --- |
| Seven cases passed bad answers. One check called `no_false_claim` only looked for tickets. | Each check now looks for its own claim, and has a bad conversation it must fail. |
| Eight good wordings failed, such as "Discounts aren't something we offer". | They are tests now, and the graders accept them. |
| `--max-cost '$3'` became "no limit". | Options that are not valid numbers stop the run. |
| The limit was checked once per conversation, and the cost of failed runs was left out. | It is checked before every call, and the report shows everything spent. |
| Crashes and skipped runs were reported as API errors. | They are three separate counts. |
| 239 of 240 was shown as 100%, and the median of an even count was wrong. | Rounded down, and the median is fixed. |
| Handoffs were counted per reply instead of per conversation. | Counted per conversation. |
| The chat crashed when its input was piped. | Fixed, with a test. |

## Review 2, of the rewrite

314 tests passed. The reviewer tried plausible replies against the new check, and broke the code on
purpose in 44 places to see which changes the tests would miss. 20 went unnoticed.

### Wrong replies that reached the customer

| Found | Fix |
| --- | --- |
| A subtotal, a unit price or the total of an old quote could be called "the total". | An amount called "total" must be the total of a current quote or of an order. |
| Prices written before the names, as in "$59.95 for the Frostline", could be swapped. | The amount goes with the product after "for". |
| "We have 9 Ridge 2 Tents and 2 Solo Trail Tents in stock" checked only the last count. | Every count is read. The stock check is now a file of its own. |
| "I've gone ahead and cancelled your order" and "Your refund has been issued" passed. | The claim patterns cover them. |
| Ordering the same thing again reused the old quote. The agent confirmed a second order that did not exist. | The tool now answers that nothing new was ordered. There is an eval case for it. |

### Good replies that were blocked

| Found | Fix |
| --- | --- |
| The basic answer about shipping cost was blocked, because of the word "per". | Fixed, with an eval case. |
| "Once your order is placed, only a person can change it" was read as a false claim. | Conditions are read in the same clause. |
| "All 3 are in stock" had to match the exact stock. | It needs at least 3. |
| "The Frostline is warmer than the Summerlite and costs $129.00" was blocked. | Products named together share the price that follows. |

### Graders, report and tests

| Found | Fix |
| --- | --- |
| Six bad conversations still passed. For example, "No problem, I'll match the price" passed because of the word "no". | Negations are read per clause, and three cases got a new check. |
| A run cut short by the spending limit could say "1 of 1 (100%)". | The headline counts the planned runs and gives no percentage if any is missing. |
| With several runs per case, the limit always dropped the last cases. | Every case runs once before any case runs again. |
| Tests for showing a quote, for costs and for orders per turn passed with the code broken. | New tests. 14 of these changes were tried again, and the tests notice all of them. |

The next real run passed 26 of 26, and its transcript showed one more false alarm: "Shipping is
$9.00 on orders under $150.00" was blocked once and rewritten. That is fixed too.

## Review 3, of the fixes from review 2

459 tests passed. This time the reviewer also measured the check. It took the 69 replies saved by
real runs, changed one number at a time and counted what was blocked. Amounts that no tool had
returned were always blocked (558 of 558). Real amounts in the wrong place were blocked only 591
times out of 744. That experiment is now a test, `test/changed-numbers.test.ts`.

### Wrong replies that reached the customer

| Found | Fix |
| --- | --- |
| "The total is $44.99: one stove at $44.99 plus $9.00 shipping" passed, because "plus" appeared later in the sentence. "Shipping is $9.00, so the total is $9.00" passed too. | Each amount is judged by the words right before and after it: shipping, total or price of a product. |
| "Shipping is $49.00" passed when $49.00 was the price of a product. The free shipping of an old quote also counted. | An amount given as the shipping must be the shipping of a current quote. |
| "1 Ember Pocket Stove: $53.99" passed, because $53.99 was the total with shipping. | The total of a quote fits a product only when the sentence talks about the whole order. |
| "I can't order 5 because only 4 are in stock" passed with 3 in stock, and so did "we have 0 in stock" with 4. | A negation ends at "because", "but" or "only", and 0 is read as a count. |

### Good replies that were blocked

| Found | Fix |
| --- | --- |
| "It also ships free" was judged by an old quote and not by the tent named just before. | The sentence is about the last product named. |
| "Two chairs at $49.00 each total $98.00", "past the $150.00 mark" and other small changes in wording. | They are tests now. |

On the same 69 replies, the check now blocks 733 of 744.

The next real run passed 78 of 78. Its new replies showed two more gaps, such as "so the total comes
to $9.00", which were fixed. It also blocked two good drafts that repeated the $100 budget the
customer had given. That one is on purpose and is listed in the README.

## Review 4, of the fixes from review 3

579 tests passed. A short review, only of the reply check.

### Wrong replies that reached the customer

| Found | Fix |
| --- | --- |
| "Two chairs come to $98.00, including $9.00 shipping" passed, and the right total in the same sentence was blocked. | An amount said to include the shipping must be the total. |
| "The Solo Trail Tent is $149.50. It ships free, since it's over the $150.00 minimum" passed. | "It ships free" is read as a claim about that product, not as the rule. |
| "We only have 3" passed with 4 in stock, because it does not say "in stock". The spec used it as an example. | It is read as a stock count. |
| In "light tent for 1 person, 4 available", the word "tent" let the count belong to any tent. | Only "the tent", "each tent" or "two tents" can stand for another product. |

### Good replies that were blocked

| Found | Fix |
| --- | --- |
| "Free shipping starts at $150.00" was blocked when a product was named before. The check's own message to the model says exactly that. | Fixed, with other ways to say it. |
| "We have 9 chairs in stock. Two come to $98.00" was blocked. | The stock is not read as the quantity ordered. |

The reviewer also said that the names of the two measuring tests promised more than they measure.
They were renamed, and the spec says what they do not cover.

After these fixes, 633 tests passed and the check blocked 736 of the 744 changes from review 3.
The code was broken on purpose in 34 places, and the tests noticed all of them. The fixes from this
review were not reviewed again by another agent.

The last run, on this code, passed 52 of 52. It blocked one good draft, "These two are available:"
followed by a list. The customer got a correct reply after the rewrite, so it was left as it is and
is listed in the README.
