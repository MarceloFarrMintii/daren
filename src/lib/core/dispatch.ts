/**
 * The dashboard, REST handler and MCP handler may load separate server bundles.
 * Share the claims and invitation queue across them in the single supported process.
 * Only the turn promise is shared, never a shop record or the result of a send.
 */
type Dispatch = {
  active: Set<string>
  tail: Promise<void>
}

const host = globalThis as typeof globalThis & { __postsprigDispatch?: Dispatch }
const dispatch = (host.__postsprigDispatch ??= { active: new Set<string>(), tail: Promise.resolve() })

export const inFlight = dispatch.active

export function claim(key: string) {
  if (inFlight.has(key)) return false
  inFlight.add(key)
  return true
}

/**
 * Different creators compete for the same daily and weekly allowance. Hold a
 * FIFO turn from the final guardrail check through persistence of its result.
 * A failed send must release its turn in finally, just like a successful send.
 */
export async function takeInvitationTurn() {
  const previous = dispatch.tail
  let release!: () => void
  dispatch.tail = new Promise<void>((resolve) => {
    release = resolve
  })
  await previous
  return release
}
