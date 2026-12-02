import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { createRuntime } from "solid-objects"
import { sqlite } from "solid-objects/database/sqlite"
import { TicketSale } from "../ticket-sale.mjs"

test("two concurrent holds on one identity: exactly one succeeds", async (t) => {
  const { runtime, sale, cleanup } = await openSale("event-42")
  t.after(cleanup)

  const results = await Promise.all(["ada", "grace"].map((buyer) => sale.hold({ buyer })))
  const held = results.filter((result) => result.held)

  assert.equal(held.length, 1)
  assert.equal(held[0].available, 0)
  assert.equal(results.filter((result) => !result.held).length, 1)
  assert.equal(await sale.available, 0)
  assert.equal(Object.keys(await sale.holds).length, 1)

  await runtime.close()
})

test("a hold's expiry still fires after a restart", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "ticket-hold-"))
  const databasePath = join(directory, "tickets.sqlite3")
  t.after(() => rm(directory, { recursive: true, force: true }))

  process.env.HOLD_MILLISECONDS = "200"

  const first = createTicketRuntime(databasePath)
  await first.install()
  const firstSale = first.ref(TicketSale, "event-42")
  const held = await firstSale.hold({ buyer: "ada" })
  assert.equal(held.held, true)
  assert.equal(await firstSale.available, 0)
  await first.close()

  const second = createTicketRuntime(databasePath)
  await second.install()
  second.register(TicketSale)
  const controller = new AbortController()
  const running = second.run(controller.signal)
  const secondSale = second.ref(TicketSale, "event-42")

  try {
    await waitUntil(async () => (await secondSale.available) === 1, {
      timeoutMilliseconds: 8_000,
      intervalMilliseconds: 50,
    })
    assert.equal(await secondSale.available, 1)
    assert.deepEqual(await secondSale.holds, {})
  } finally {
    controller.abort()
    await running
    await second.close()
  }
})

async function openSale(eventId) {
  const directory = await mkdtemp(join(tmpdir(), "ticket-hold-"))
  const runtime = createTicketRuntime(join(directory, "tickets.sqlite3"))
  await runtime.install()
  return {
    runtime,
    sale: runtime.ref(TicketSale, eventId),
    cleanup: async () => {
      await runtime.close().catch(() => {})
      await rm(directory, { recursive: true, force: true })
    },
  }
}

function createTicketRuntime(path) {
  return createRuntime({
    database: sqlite({ path }),
    authorizeMessage: () => true,
    authorizeQuery: () => true,
  })
}

async function waitUntil(condition, { timeoutMilliseconds, intervalMilliseconds }) {
  const startedAt = Date.now()
  while (Date.now() - startedAt < timeoutMilliseconds) {
    if (await condition()) return
    await new Promise((resolve) => setTimeout(resolve, intervalMilliseconds))
  }
  throw new Error(`timed out after ${timeoutMilliseconds}ms waiting for expiry after restart`)
}
