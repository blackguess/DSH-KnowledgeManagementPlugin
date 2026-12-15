/** HTTP API and book reader routes for the knowledge library. */

import { BOOK_CSP } from './store.js'

/** A client-facing HTTP error with a stable code. */
class ApiError extends Error {
  constructor(status, code, message) {
    super(message)
    this.name = 'ApiError'
    this.status = status
    this.code = code
  }
}

function json(payload, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

function errorJson(error, fallbackStatus = 500) {
  const status = Number.isInteger(error?.status) ? error.status : fallbackStatus
  const code = typeof error?.code === 'string' ? error.code : 'internal'
  const message = error instanceof Error ? error.message : String(error)
  return json({ ok: false, error: { code, message } }, status)
}

function requiredBodyString(body, name) {
  const value = body[name]
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ApiError(400, 'request-invalid', `${name} is required`)
  }
  return value.trim()
}

/**
 * Create the Fetch-style handler for POST /knowledge-library/api.
 * Successful responses use { ok: true, ... }; failures use
 * { ok: false, error: { code, message } }.
 */
export function createApiHandler({ store, integrate, ensureReady }) {
  return async function handle(request) {
    try {
      if (request.method.toUpperCase() !== 'POST') {
        throw new ApiError(405, 'request-invalid', 'only POST is supported')
      }
      const contentType = String(request.headers.get('content-type') ?? '').split(';', 1)[0].trim().toLowerCase()
      if (contentType !== 'application/json') {
        throw new ApiError(415, 'request-invalid', 'content-type must be application/json')
      }
      let body
      try {
        body = await request.json()
      } catch {
        throw new ApiError(400, 'request-invalid', 'request body must be valid JSON')
      }
      if (body === null || typeof body !== 'object' || Array.isArray(body)) {
        throw new ApiError(400, 'request-invalid', 'request body must be a JSON object')
      }
      if (typeof body.action !== 'string') {
        throw new ApiError(400, 'request-invalid', 'action is required')
      }

      await ensureReady()
      if (body.action === 'list') {
        return json({ ok: true, categories: store.listTree() })
      }
      if (body.action === 'create') {
        const title = typeof body.title === 'string' ? body.title : ''
        const parentId = typeof body.parentId === 'string' && body.parentId.trim() !== ''
          ? body.parentId.trim()
          : null
        const locale = typeof body.locale === 'string' ? body.locale.trim() : ''
        const lang = locale === ''
          ? undefined
          : (locale.toLowerCase().startsWith('zh') ? 'zh-CN' : 'en')
        return json({ ok: true, category: await store.createCategory(title, parentId, { lang }) })
      }
      if (body.action === 'rename') {
        const categoryId = requiredBodyString(body, 'categoryId')
        const title = typeof body.title === 'string' ? body.title : ''
        return json({ ok: true, category: await store.renameCategory(categoryId, title) })
      }
      if (body.action === 'delete') {
        const categoryId = requiredBodyString(body, 'categoryId')
        return json({ ok: true, deleted: (await store.deleteCategory(categoryId)).deleted })
      }
      if (body.action === 'integrate') {
        const sessionId = requiredBodyString(body, 'sessionId')
        const messageId = requiredBodyString(body, 'messageId')
        const categoryId = requiredBodyString(body, 'categoryId')
        const result = await integrate({ sessionId, messageId, categoryId })
        return json({ ok: true, result })
      }
      throw new ApiError(400, 'request-invalid', `unknown action: ${body.action}`)
    } catch (error) {
      return errorJson(error)
    }
  }
}

/**
 * Adapt a Fetch-style API handler to a Node HTTP handler. The WebServer route
 * must check the owner Peer before calling this adapter.
 */
export function createNodeHandler(handle) {
  return async function nodeHandler(req, res) {
    try {
      if ((req.method ?? 'GET').toUpperCase() !== 'POST') {
        res.writeHead(405, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', allow: 'POST' })
        res.end(JSON.stringify({ ok: false, error: { code: 'request-invalid', message: 'only POST is supported' } }))
        return
      }
      const chunks = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > 2 * 1024 * 1024) {
          res.writeHead(413, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
          res.end(JSON.stringify({ ok: false, error: { code: 'request-too-large', message: 'request body is too large' } }))
          return
        }
        chunks.push(chunk)
      }
      const headers = new Headers()
      for (const [key, value] of Object.entries(req.headers)) {
        if (value === undefined) continue
        if (Array.isArray(value)) {
          for (const item of value) headers.append(key, item)
        } else {
          headers.set(key, value)
        }
      }
      const request = new Request(new URL(req.url ?? '/', 'http://dsh.local'), {
        method: 'POST',
        headers,
        body: Buffer.concat(chunks),
      })
      const response = await handle(request)
      res.statusCode = response.status
      response.headers.forEach((value, key) => res.setHeader(key, value))
      res.end(Buffer.from(await response.arrayBuffer()))
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      if (!res.headersSent) {
        res.writeHead(500, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' })
        res.end(JSON.stringify({ ok: false, error: { code: 'internal', message } }))
      } else {
        res.destroy(error)
      }
    }
  }
}

function sendText(res, status, text, contentType = 'text/plain; charset=utf-8') {
  res.statusCode = status
  res.setHeader('content-type', contentType)
  res.setHeader('cache-control', 'no-store')
  res.end(text)
}

function parseBookRequest(req) {
  const method = (req.method ?? 'GET').toUpperCase()
  if (method !== 'GET' && method !== 'HEAD') {
    return { error: { status: 405, message: 'only GET and HEAD are supported' } }
  }
  const url = new URL(req.url ?? '/', 'http://dsh.local')
  const prefix = '/knowledge-library/book/'
  if (!url.pathname.startsWith(prefix)) {
    return { error: { status: 404, message: 'book not found' } }
  }
  let id
  try {
    id = decodeURIComponent(url.pathname.slice(prefix.length))
  } catch {
    return { error: { status: 400, message: 'category id is not valid' } }
  }
  if (!id || id.includes('/')) {
    return { error: { status: 404, message: 'book not found' } }
  }
  const rawVersion = url.searchParams.get('v')
  let version
  if (rawVersion !== null) {
    if (!/^[1-9]\d*$/u.test(rawVersion)) {
      return { error: { status: 400, message: 'version must be a positive integer' } }
    }
    version = Number(rawVersion)
  }
  return { method, id, version }
}

/** GET/HEAD /knowledge-library/book/<categoryId>?v=N returns one HTML version. */
export function createBookHandler({ store, ensureReady }) {
  return async function handleBook(req, res) {
    const parsed = parseBookRequest(req)
    if (parsed.error !== undefined) {
      sendText(res, parsed.error.status, parsed.error.message)
      return
    }
    try {
      await ensureReady()
      const book = await store.readBook(parsed.id, parsed.version)
      res.statusCode = 200
      res.setHeader('content-type', 'text/html; charset=utf-8')
      res.setHeader('cache-control', 'no-store')
      res.setHeader('content-security-policy', BOOK_CSP)
      res.setHeader('x-content-type-options', 'nosniff')
      res.setHeader('referrer-policy', 'no-referrer')
      if (parsed.method === 'HEAD') {
        res.end()
        return
      }
      res.end(book.html)
    } catch (error) {
      const status = Number.isInteger(error?.status) ? error.status : 500
      const message = error instanceof Error ? error.message : String(error)
      sendText(res, status, message)
    }
  }
}
