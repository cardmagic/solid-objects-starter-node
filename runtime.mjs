import { configure } from "solid-objects"
import { sqlite } from "solid-objects/database/sqlite"
import { TicketSale } from "./ticket-sale.mjs"

// These authorization callbacks are for this local example only. Production
// policies must bind actor IDs and operations to the authenticated user or
// tenant.

export function databasePath() {
  return process.env.TICKET_DATABASE ?? "tickets.sqlite3"
}

export function createAppRuntime() {
  const runtime = configure({
    database: sqlite({ path: databasePath() }),
    authorizeMessage: () => true,
    authorizeQuery: () => true,
  })
  runtime.register(TicketSale)
  return runtime
}
