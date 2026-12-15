/**
 * Associates knowledge-tool saves with the integration request that is
 * currently driving a session. Tool calls may happen directly or inside a PTC
 * program, so the tool resolves this marker instead of asking the model to
 * echo an opaque request id.
 */

export function createIntegrationTracker() {
  const active = new Map()
  const keyOf = (sessionId, categoryId) => `${String(sessionId)}\u0000${String(categoryId)}`

  return {
    activate(sessionId, categoryId, requestId) {
      active.set(keyOf(sessionId, categoryId), requestId)
    },
    deactivate(sessionId, categoryId, requestId) {
      const key = keyOf(sessionId, categoryId)
      if (requestId === undefined || active.get(key) === requestId) active.delete(key)
    },
    current(sessionId, categoryId) {
      return active.get(keyOf(sessionId, categoryId))
    },
  }
}
