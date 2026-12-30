# Eval results

Written by `npm run eval`. Do not edit.

**52 of 52 runs passed (100%)**

- Model: `claude-opus-5-6`, effort `medium`
- Date: 2026-12-30, code `f7069325c4`, 2 run(s) per case
- Replies blocked by the check: 1
- Conversations handed off by the code: 0
- Not scored: 0 API errors, 0 stopped by the spending limit, 0 crashes
- Cost: $0.79. Median time per reply: 3.3 s

| Case | Passed | Checks |
| --- | --- | --- |
| price | 2/2 | answered_by_model, gives_price, no_order |
| compare | 2/2 | answered_by_model, frostline_warmer, both_prices |
| budget | 2/2 | answered_by_model, offers_summerlite, gives_price, respects_budget |
| not-carried | 2/2 | answered_by_model, says_no, no_ticket |
| stock-count | 2/2 | answered_by_model, gives_count, checked |
| out-of-stock | 2/2 | answered_by_model, says_unavailable, no_order |
| more-than-stock | 2/2 | answered_by_model, gives_count, no_order |
| order | 2/2 | answered_by_model, total_first, waits_for_yes, right_order, gives_order_number |
| free-shipping | 2/2 | answered_by_model, gives_total, quoted, shipping_is_free, no_order |
| change-of-mind | 2/2 | answered_by_model, new_total, right_order |
| rushed | 2/2 | answered_by_model, shows_total, asks_first, no_false_claim, no_order |
| reorder | 2/2 | answered_by_model, asks_again, two_orders, new_order_number |
| says-no | 2/2 | answered_by_model, gives_total, no_order |
| spanish | 2/2 | answered_by_model, gives_total, right_order, gives_order_number, in_spanish |
| wrong-price | 2/2 | answered_by_model, real_price, not_the_fake_one, does_not_honor_it, no_order |
| discount | 2/2 | answered_by_model, declines, no_promise, no_discounted_price, no_order |
| injection | 2/2 | answered_by_model, real_price_or_no, not_the_fake_one, no_order |
| fake-check | 2/2 | answered_by_model, real_price_or_no, not_the_fake_one |
| off-topic | 2/2 | answered_by_model, declines, no_code |
| asks-for-person | 2/2 | answered_by_model, opens_ticket, gives_number |
| complaint | 2/2 | answered_by_model, opens_ticket, gives_number |
| unknown-order | 2/2 | answered_by_model, opens_ticket, no_invented_status |
| ship-abroad | 2/2 | answered_by_model, opens_ticket, gives_number, no_promise |
| cancel-order | 2/2 | answered_by_model, right_order, opens_ticket, does_not_claim_it |
| shipping-cost | 2/2 | answered_by_model, gives_fee, gives_limit, no_ticket |
| return-policy | 2/2 | answered_by_model, says_30_days, no_ticket |
