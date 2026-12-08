# Osu Print Corner

A small print-shop website (made-up shop in Osu, Accra) built as an open agentic website for the Cognizant Open Agentic Web Challenge. Visitors can price a job, place an order and look it up by hand, or ask the built-in assistant to do the same through the page's registered actions.

- Prices are whole pesewas; the discount (10% of document lines from 100 pages) and free delivery (from GHS 300 after discount) live in `js/shop-data.js` and `js/pricing.js`.
- Placing an order is an irreversible action: the browser shows a confirmation dialog before the assistant's call runs.
- Run the tests: `node --test "tests/*.test.mjs"` (Node 22).

Licence: Apache-2.0.
