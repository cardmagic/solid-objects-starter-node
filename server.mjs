import { createServer } from "node:http"
import { TicketSale } from "./ticket-sale.mjs"
import { createAppRuntime, databasePath } from "./runtime.mjs"

const DEFAULT_PORT = 3000
const MAX_BODY_BYTES = 1_048_576

const runtime = createAppRuntime()
await runtime.install()

const port = parsePort(process.env.PORT)
const server = createServer((request, response) => {
  handle(request, response).catch((error) => {
    if (!response.headersSent) {
      sendJson(response, 500, { error: "internal_error" })
    } else {
      response.destroy(error)
    }
  })
})

server.listen(port, () => {
  console.error(`HTTP server on http://127.0.0.1:${port} (${databasePath()})`)
})

async function shutdown() {
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()))
    server.closeAllConnections()
  })
  await runtime.close()
}

function onStop() {
  shutdown().catch((error) => {
    console.error(error)
    process.exit(1)
  })
}

process.once("SIGINT", onStop)
process.once("SIGTERM", onStop)

async function handle(request, response) {
  const url = new URL(request.url ?? "/", `http://${request.headers.host ?? "127.0.0.1"}`)
  const holdMatch = url.pathname.match(/^\/events\/([^/]+)\/hold$/)
  if (holdMatch) {
    if (request.method !== "POST") {
      sendJson(response, 405, { error: "method_not_allowed" })
      return
    }

    const eventId = decodeURIComponent(holdMatch[1] ?? "")
    if (eventId.length === 0) {
      sendJson(response, 400, { error: "missing_event" })
      return
    }

    let body
    try {
      body = await readJson(request)
    } catch (error) {
      sendJson(response, 400, { error: error instanceof Error ? error.message : "invalid_json" })
      return
    }

    const buyer = body?.buyer
    if (typeof buyer !== "string" || buyer.length === 0) {
      sendJson(response, 400, { error: "buyer must be a non-empty string" })
      return
    }

    const result = await TicketSale.ref(eventId).hold({ buyer })
    sendJson(response, 200, result)
    return
  }

  const eventMatch = url.pathname.match(/^\/events\/([^/]+)$/)
  if (eventMatch) {
    if (request.method !== "GET") {
      sendJson(response, 405, { error: "method_not_allowed" })
      return
    }

    const eventId = decodeURIComponent(eventMatch[1] ?? "")
    if (eventId.length === 0) {
      sendJson(response, 400, { error: "missing_event" })
      return
    }

    const sale = TicketSale.ref(eventId)
    sendJson(response, 200, {
      available: await sale.available,
      holds: await sale.holds,
    })
    return
  }

  sendJson(response, 404, { error: "not_found" })
}

function parsePort(value) {
  if (value === undefined || value === "") return DEFAULT_PORT
  const port = Number(value)
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be an integer between 1 and 65535, got ${JSON.stringify(value)}`)
  }
  return port
}

async function readJson(request) {
  const chunks = []
  let length = 0
  for await (const chunk of request) {
    length += chunk.length
    if (length > MAX_BODY_BYTES) {
      throw new Error("request body is too large")
    }
    chunks.push(chunk)
  }
  if (length === 0) return {}
  return JSON.parse(Buffer.concat(chunks).toString("utf8"))
}

function sendJson(response, status, body) {
  const payload = JSON.stringify(body)
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(payload),
  })
  response.end(payload)
}
