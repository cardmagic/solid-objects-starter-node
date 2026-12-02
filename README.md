# Solid Objects starter for Node

A Node.js app with one actor per ticket: two buyers can race for the
same seat, a hold and its ten-minute expiry commit together, and the
expiry still fires after a restart.

State lives in a SQLite file through Node's built-in driver.

Requirements: Node.js 24.4 or newer. The package is ESM-only.

    npm install
    npm test          # two buyers race for one seat; exactly one hold succeeds
    npm start         # HTTP server on :3000
    npm run work      # runs scheduled expiries

Delivery of scheduled work is at least once, not exactly once.

## HTTP route

In one terminal, start the worker that runs scheduled expiries:

    npm run work

In another, start the HTTP server and race two buyers for the same seat:

    npm start

    curl -s -X POST http://127.0.0.1:3000/events/event-42/hold \
      -H 'content-type: application/json' \
      -d '{"buyer":"ada"}'

    curl -s -X POST http://127.0.0.1:3000/events/event-42/hold \
      -H 'content-type: application/json' \
      -d '{"buyer":"grace"}'

Exactly one of those responses has `"held": true`. The successful hold and its
ten-minute expiry are committed together in `tickets.sqlite3`.

`GET /events/event-42` returns the current `available` count and holds.

To see the expiry after a restart, stop the worker before the ten minutes are
up, then start it again with `npm run work`. The reminder is still in the
SQLite file and runs when the process returns. The test uses a short hold so
it can prove that path without waiting ten minutes.

Set `TICKET_DATABASE` to use a different SQLite path, and `PORT` to change the
HTTP port.

The authorization callbacks in `runtime.mjs` are for this local example only.
Production policies must bind actor IDs and operations to the authenticated
user or tenant.

## Files

- `ticket-sale.mjs` — the `TicketSale` actor: `hold` and scheduled `expire`
- `server.mjs` — `node:http` routes
- `work.mjs` — `runtime.run()` for scheduled expiries
- `runtime.mjs` — shared SQLite runtime
- `test/ticket-hold.test.mjs` — two concurrent holds on one identity, and expiry after a restart

## License

MIT. See `MIT-LICENSE`.
