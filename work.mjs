import { TicketSale } from "./ticket-sale.mjs"
import { createAppRuntime, databasePath } from "./runtime.mjs"

const runtime = createAppRuntime()
await runtime.install()
runtime.register(TicketSale)

const controller = new AbortController()
const shutdown = () => controller.abort()
process.once("SIGINT", shutdown)
process.once("SIGTERM", shutdown)

console.error(`Running scheduled expiries from ${databasePath()}`)

try {
  await runtime.run(controller.signal)
} finally {
  await runtime.close()
}
