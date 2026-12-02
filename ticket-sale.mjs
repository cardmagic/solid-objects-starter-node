import { Actor } from "solid-objects"

const DEFAULT_HOLD_MILLISECONDS = 10 * 60 * 1000

export function holdMilliseconds() {
  const raw = process.env.HOLD_MILLISECONDS
  if (raw === undefined || raw === "") return DEFAULT_HOLD_MILLISECONDS
  const value = Number(raw)
  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`HOLD_MILLISECONDS must be a non-negative number, got ${JSON.stringify(raw)}`)
  }
  return value
}

export class TicketSale extends Actor {
  static actorType = "TicketSale"

  available = 1
  holds = {}

  hold({ buyer }) {
    if (this.available === 0 || Object.hasOwn(this.holds, buyer)) {
      return { held: false, available: this.available }
    }

    this.available -= 1
    this.holds = { ...this.holds, [buyer]: Date.now() }
    this.schedule({
      at: new Date(Date.now() + holdMilliseconds()),
      key: buyer,
    }).expire({ buyer })
    return { held: true, available: this.available }
  }

  expire({ buyer }) {
    if (!Object.hasOwn(this.holds, buyer)) return this.available

    const remainingHolds = { ...this.holds }
    delete remainingHolds[buyer]
    this.holds = remainingHolds
    this.available += 1
    return this.available
  }
}
