/**
 * Knowledge manager bundle host half: registers the knowledge tools and the
 * local HTTP endpoints used by the reply action and the HTML reader.
 */

import os from 'node:os'
import path from 'node:path'
import { createApiHandler, createBookHandler, createNodeHandler } from './lib/api.js'
import { createIntegrator } from './lib/integrator.js'
import { createKnowledgeStore } from './lib/store.js'
import { createKnowledgeTools } from './lib/tools.js'
import { createIntegrationTracker } from './lib/tracker.js'

export const name = 'knowledge-manager'

/** The tool registry is required; the HTTP routes mount when a web server exists. */
export const inject = ['tools']

/** Resolve the library directory from config, then the environment, then DSH_HOME. */
function resolveDataDir(config) {
  const configured = typeof config.dataDir === 'string' ? config.dataDir.trim() : ''
  if (configured) return path.resolve(configured)
  const fromEnvironment = typeof process.env.DSH_KNOWLEDGE_DIR === 'string'
    ? process.env.DSH_KNOWLEDGE_DIR.trim()
    : ''
  if (fromEnvironment) return path.resolve(fromEnvironment)
  const home = typeof process.env.DSH_HOME === 'string' && process.env.DSH_HOME.trim()
    ? process.env.DSH_HOME.trim()
    : path.join(os.homedir(), '.dsh')
  return path.join(home, 'knowledge-library')
}

/** Reject every non-owner Peer before the two library routes run. */
function ownerOnly(handler) {
  return async function ownerRoute(req, res, peer) {
    if (peer?.principal?.kind !== 'owner') {
      res.statusCode = 403
      res.setHeader('content-type', 'application/json; charset=utf-8')
      res.setHeader('cache-control', 'no-store')
      res.end(JSON.stringify({ ok: false, error: { code: 'forbidden', message: 'owner access required' } }))
      return
    }
    await handler(req, res, peer)
  }
}

export function apply(ctx, config = {}) {
  const settings = config !== null && typeof config === 'object' ? config : {}
  const store = createKnowledgeStore({ dataDir: resolveDataDir(settings) })
  const tracker = createIntegrationTracker()

  // Keep one initialization attempt in flight, and allow a retry after a failure.
  let initPromise
  const ensureReady = () => {
    if (initPromise === undefined) {
      initPromise = store.ensureReady().catch((error) => {
        initPromise = undefined
        throw error
      })
    }
    return initPromise
  }

  for (const tool of createKnowledgeTools({
    store,
    ensureReady,
    resolveRequestId: (sessionId, categoryId) => tracker.current(sessionId, categoryId),
  })) {
    ctx.effect(() => ctx.tools.register(tool), `knowledge-manager: tool ${tool.name}`)
  }

  // The web server and agent service can arrive after this plugin in the
  // composition; mount the routes and integrator together when both exist.
  ctx.inject(['webServer', 'agents'], (webCtx) => {
    const integrator = createIntegrator({
      agents: webCtx.agents,
      store,
      ensureReady,
      tracker,
      subscribeSessionEvents: listener => ctx.on('session/event', listener),
      subscribeInboxDiscarded: listener => ctx.on('agent/inbox/discarded', listener),
    })
    const api = createNodeHandler(createApiHandler({
      store,
      integrate: integrator.integrate,
      ensureReady,
    }))
    const book = createBookHandler({ store, ensureReady })

    webCtx.effect(() => webCtx.webServer.register({
      kind: 'exact',
      path: '/knowledge-library/api',
      auth: 'required',
      handler: ownerOnly(api),
    }), 'knowledge-manager: API')

    webCtx.effect(() => webCtx.webServer.register({
      kind: 'prefix',
      path: '/knowledge-library/book',
      auth: 'required',
      handler: ownerOnly(book),
    }), 'knowledge-manager: book reader')
  })
}
