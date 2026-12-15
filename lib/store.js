/**
 * Durable knowledge library: nested categories ("books") whose content is
 * stored as versioned, self-contained HTML files.
 *
 * Layout:
 *   <dataDir>/library.json
 *   <dataDir>/books/<categoryId>/v1.html, v2.html, ...
 */

import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

export const MAX_TITLE_CHARS = 80
export const MAX_HTML_CHARS = 1_500_000
export const BOOK_CSP = "default-src 'none'; style-src 'unsafe-inline'; img-src data: https: http:; font-src data:; base-uri 'none'; form-action 'none';"

const LIBRARY_VERSION = 1
const CSP_MARKER = 'data-knowledge-book="csp-v1"'
const CSP_META = `<meta http-equiv="Content-Security-Policy" ${CSP_MARKER} content="${BOOK_CSP.replace(/"/gu, '&quot;')}">`
const BLOCKED_TAGS = ['script', 'iframe', 'object', 'embed', 'base']

/** A failure with a stable code and an HTTP-ish status for the UI route. */
export class KnowledgeError extends Error {
  constructor(code, message, status = 400) {
    super(message)
    this.name = 'KnowledgeError'
    this.code = code
    this.status = status
  }
}

function nowIso() {
  return new Date().toISOString()
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/gu, character => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character])
}

function validateTitle(title) {
  if (typeof title !== 'string') {
    throw new KnowledgeError('invalid-title', 'Category title must be a non-empty string.')
  }
  const value = title.replace(/\s+/gu, ' ').trim()
  if (!value) throw new KnowledgeError('invalid-title', 'Category title must be a non-empty string.')
  if (value.length > MAX_TITLE_CHARS) {
    throw new KnowledgeError('invalid-title', `Category title must be at most ${MAX_TITLE_CHARS} characters.`)
  }
  return value
}

/**
 * Validate an agent-supplied complete HTML document.
 * Scripts and active embeds are rejected; the document receives a restrictive
 * CSP meta element when stored, and the reader route sends the same CSP header.
 */
function validateBookHtml(html) {
  if (typeof html !== 'string' || html.trim() === '') {
    throw new KnowledgeError('invalid-html', 'HTML must be a non-empty string.')
  }
  if (html.length > MAX_HTML_CHARS) {
    throw new KnowledgeError('invalid-html', `HTML must be at most ${MAX_HTML_CHARS} characters.`)
  }
  if (!/^\uFEFF?\s*<!doctype\s+html\s*>/iu.test(html)) {
    throw new KnowledgeError('invalid-html', 'HTML must start with <!DOCTYPE html>.')
  }
  if (!/<\s*html\b/iu.test(html) || !/<\s*head\b/iu.test(html) || !/<\/\s*head\s*>/iu.test(html)
    || !/<\s*body\b/iu.test(html) || !/<\/\s*body\s*>/iu.test(html) || !/<\/\s*html\s*>/iu.test(html)) {
    throw new KnowledgeError('invalid-html', 'HTML must be a complete document with <html>, <head>...</head>, <body>...</body>, and </html>.')
  }
  assertSafeMarkup(html, 'HTML')
  return html
}

/** Validate one section fragment that will be inserted into an existing book. */
function validateHtmlFragment(fragment) {
  if (typeof fragment !== 'string' || fragment.trim() === '') {
    throw new KnowledgeError('invalid-html', 'The section fragment must be a non-empty string.')
  }
  if (fragment.length > MAX_HTML_CHARS) {
    throw new KnowledgeError('invalid-html', `The section fragment must be at most ${MAX_HTML_CHARS} characters.`)
  }
  if (/<!doctype\b|<\s*\/?\s*(?:html|head|body)\b/iu.test(fragment)) {
    throw new KnowledgeError('invalid-html', 'Pass only the new section markup; do not include <!DOCTYPE>, <html>, <head>, or <body> tags.')
  }
  assertSafeMarkup(fragment, 'The section fragment')
  return fragment
}

function assertSafeMarkup(html, label) {
  for (const tag of BLOCKED_TAGS) {
    if (new RegExp(`<\\s*${tag}\\b`, 'iu').test(html)) {
      throw new KnowledgeError('invalid-html', `${label} must not contain <${tag}>. Remove it and save again.`)
    }
  }
  if (/<meta\b[^>]*http-equiv\s*=\s*["']?refresh/iu.test(html)) {
    throw new KnowledgeError('invalid-html', `${label} must not contain a meta refresh directive.`)
  }
}

function withBookCsp(html) {
  return html
    .replace(/<meta\b[^>]*data-knowledge-book="csp-v1"[^>]*>\s*/giu, '')
    .replace(/<head\b[^>]*>/iu, match => `${match}\n${CSP_META}`)
}

function starterHtml({ title, pathTitle, createdAt, lang = 'zh-CN' }) {
  const safeTitle = escapeHtml(title)
  const safePath = escapeHtml(pathTitle)
  const date = createdAt.slice(0, 10)
  const english = lang === 'en'
  const documentLanguage = english ? 'en' : 'zh-CN'
  const createdLabel = english ? 'Created' : '创建于'
  const emptyTitle = english ? 'This book has no content yet' : '这本书还没有内容'
  const emptyBody = english
    ? 'Click “Save to knowledge” under an assistant reply in the conversation, choose this category, and the agent will integrate the reply here as a new HTML version.'
    : '在对话中点击助手回复下方的“存入知识库”，选择这个分类，agent 会把回复整理进这里并生成新的 HTML 版本。'
  return `<!DOCTYPE html>
<html lang="${documentLanguage}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safeTitle}</title>
<style>
:root {
  color-scheme: light dark;
  --ink: #1f2937;
  --muted: #667085;
  --paper: #fbfaf7;
  --line: #d9d3c7;
  --accent: #2b6cb0;
}
@media (prefers-color-scheme: dark) {
  :root {
    --ink: #e6e8eb;
    --muted: #9aa4b2;
    --paper: #171a1f;
    --line: #323842;
    --accent: #7fb3f0;
  }
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: var(--paper);
  color: var(--ink);
  font-family: "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;
  line-height: 1.75;
}
.book { max-width: 860px; margin: 0 auto; padding: 56px 28px 80px; }
.cover { border-bottom: 2px solid var(--line); padding-bottom: 28px; margin-bottom: 40px; }
.eyebrow { letter-spacing: .18em; font-size: 12px; color: var(--accent); font-weight: 700; }
h1 { font-size: clamp(2rem, 6vw, 3rem); line-height: 1.2; margin: 10px 0 14px; }
.path, .date { color: var(--muted); margin: 4px 0; font-size: 14px; }
.empty { border: 1px dashed var(--line); border-radius: 16px; padding: 28px; color: var(--muted); }
.empty h2 { color: var(--ink); margin-top: 0; font-size: 20px; }
code, pre { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; }
pre { overflow-x: auto; padding: 16px; background: rgba(127, 127, 127, .1); border-radius: 10px; }
blockquote { margin: 16px 0; padding: 4px 16px; border-left: 3px solid var(--accent); color: var(--muted); }
table { border-collapse: collapse; width: 100%; }
th, td { border: 1px solid var(--line); padding: 8px 10px; text-align: left; vertical-align: top; }
a { color: var(--accent); }
</style>
</head>
<body>
<article class="book">
  <header class="cover">
    <p class="eyebrow">KNOWLEDGE BOOK</p>
    <h1>${safeTitle}</h1>
    <p class="path">${safePath}</p>
    <p class="date">${createdLabel} ${date}</p>
  </header>
  <main data-knowledge-content>
    <!-- knowledge-placeholder-start -->
    <section class="empty">
      <h2>${emptyTitle}</h2>
      <p>${emptyBody}</p>
    </section>
    <!-- knowledge-placeholder-end -->
  </main>
</article>
</body>
</html>
`
}

function categoryView(state, id) {
  const category = state.categories[id]
  return {
    id: category.id,
    title: category.title,
    parentId: category.parentId,
    lang: category.lang,
    pathTitle: pathTitles(state, id).join(' / '),
    currentVersion: category.currentVersion,
    versionCount: category.versions.length,
    createdAt: category.createdAt,
    updatedAt: category.updatedAt,
  }
}

function pathTitles(state, id) {
  const parts = []
  const seen = new Set()
  let current = state.categories[id]
  while (current !== undefined) {
    if (seen.has(current.id)) throw new Error('library.json contains a category cycle')
    seen.add(current.id)
    parts.push(current.title)
    current = current.parentId === null ? undefined : state.categories[current.parentId]
  }
  return parts.reverse()
}

function normalizeLibrary(raw) {
  if (raw === null || typeof raw !== 'object' || raw.version !== LIBRARY_VERSION
    || raw.categories === null || typeof raw.categories !== 'object' || Array.isArray(raw.categories)) {
    throw new Error('library.json has an unsupported structure')
  }
  const categories = {}
  for (const [id, value] of Object.entries(raw.categories)) {
    if (value === null || typeof value !== 'object') {
      throw new Error(`library.json category "${id}" is invalid`)
    }
    const title = typeof value.title === 'string' ? value.title.trim() : ''
    if (!title) throw new Error(`library.json category "${id}" has no title`)
    if (!Array.isArray(value.versions) || value.versions.length === 0) {
      throw new Error(`library.json category "${id}" has no HTML versions`)
    }
    const versions = value.versions.map((version, index) => {
      if (version === null || typeof version !== 'object' || !Number.isInteger(version.version)
        || typeof version.file !== 'string' || !/^v\d+\.html$/u.test(version.file)) {
        throw new Error(`library.json category "${id}" has an invalid version at index ${index}`)
      }
      return {
        version: version.version,
        file: version.file,
        createdAt: typeof version.createdAt === 'string' ? version.createdAt : nowIso(),
        ...(typeof version.note === 'string' && version.note ? { note: version.note } : {}),
        ...(typeof version.sessionId === 'string' && version.sessionId ? { sessionId: version.sessionId } : {}),
        ...(typeof version.requestId === 'string' && version.requestId ? { requestId: version.requestId } : {}),
        ...(Number.isInteger(version.bytes) ? { bytes: version.bytes } : {}),
      }
    })
    const currentVersion = Number.isInteger(value.currentVersion)
      ? value.currentVersion
      : versions[versions.length - 1].version
    if (!versions.some(version => version.version === currentVersion)) {
      throw new Error(`library.json category "${id}" points at a missing current version`)
    }
    const parentId = typeof value.parentId === 'string' && value.parentId ? value.parentId : null
    const createdAt = typeof value.createdAt === 'string' ? value.createdAt : nowIso()
    const lang = value.lang === 'en' ? 'en' : 'zh-CN'
    categories[id] = {
      id,
      title,
      parentId,
      lang,
      createdAt,
      updatedAt: typeof value.updatedAt === 'string' ? value.updatedAt : createdAt,
      versions,
      currentVersion,
    }
  }
  for (const category of Object.values(categories)) {
    if (category.parentId !== null && categories[category.parentId] === undefined) {
      throw new Error(`library.json category "${category.id}" has a missing parent`)
    }
  }
  for (const id of Object.keys(categories)) {
    const seen = new Set()
    let current = id
    while (current !== null) {
      if (seen.has(current)) throw new Error('library.json contains a category cycle')
      seen.add(current)
      current = categories[current].parentId
    }
  }
  return { version: LIBRARY_VERSION, categories }
}

async function writeAtomic(file, content) {
  await mkdir(path.dirname(file), { recursive: true })
  const temporary = `${file}.${process.pid}.${randomUUID()}.tmp`
  await writeFile(temporary, content, 'utf8')
  try {
    await rename(temporary, file)
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {})
    throw error
  }
}

/**
 * Create a file-backed store. Reads are synchronous after ensureReady; every
 * mutation is serialized, written atomically, and committed to memory only
 * after the file write succeeds.
 */
export function createKnowledgeStore({ dataDir }) {
  const libraryFile = path.join(dataDir, 'library.json')
  const booksDir = path.join(dataDir, 'books')
  let state = null
  let loading = null
  let writeChain = Promise.resolve()

  const bookFile = (id, file) => path.join(booksDir, id, file)
  const relativeBookFile = (id, file) => path.relative(dataDir, bookFile(id, file)).split(path.sep).join('/')

  async function persist(value) {
    await writeAtomic(libraryFile, `${JSON.stringify(value, null, 2)}\n`)
  }

  async function load() {
    if (state !== null) return state
    if (loading === null) {
      loading = (async () => {
        await mkdir(booksDir, { recursive: true })
        let raw
        try {
          raw = await readFile(libraryFile, 'utf8')
        } catch (error) {
          if (error !== null && typeof error === 'object' && error.code === 'ENOENT') {
            const empty = { version: LIBRARY_VERSION, categories: {} }
            await persist(empty)
            state = empty
            return state
          }
          throw error
        }
        let parsed
        try {
          parsed = JSON.parse(raw)
        } catch {
          throw new Error('library.json is not valid JSON')
        }
        state = normalizeLibrary(parsed)
        return state
      })().catch((error) => {
        loading = null
        throw error
      })
    }
    return loading
  }

  function enqueue(operation) {
    const run = writeChain.then(operation, operation)
    writeChain = run.then(() => undefined, () => undefined)
    return run
  }

  async function ensureReady() {
    return load()
  }

  function listTree() {
    if (state === null) throw new Error('knowledge library is not loaded')
    const childrenByParent = new Map()
    for (const category of Object.values(state.categories)) {
      const siblings = childrenByParent.get(category.parentId) ?? []
      siblings.push(category)
      childrenByParent.set(category.parentId, siblings)
    }
    for (const siblings of childrenByParent.values()) {
      siblings.sort((left, right) => left.createdAt.localeCompare(right.createdAt) || left.title.localeCompare(right.title))
    }
    const build = (parentId) => (childrenByParent.get(parentId) ?? []).map(category => ({
      ...categoryView(state, category.id),
      children: build(category.id),
    }))
    return build(null)
  }

  function categoryInfo(id) {
    if (state === null) throw new Error('knowledge library is not loaded')
    const category = state.categories[id]
    if (category === undefined) {
      throw new KnowledgeError('not-found', `Knowledge category "${id}" was not found.`, 404)
    }
    return categoryView(state, id)
  }

  async function createCategory(title, parentId = null, options = {}) {
    return enqueue(async () => {
      await load()
      const cleanTitle = validateTitle(title)
      const cleanParent = parentId === undefined || parentId === null || parentId === '' ? null : parentId
      if (cleanParent !== null && (typeof cleanParent !== 'string' || state.categories[cleanParent] === undefined)) {
        throw new KnowledgeError('not-found', 'Parent category was not found.', 404)
      }
      const duplicate = Object.values(state.categories).some(category => category.parentId === cleanParent
        && category.title.toLocaleLowerCase() === cleanTitle.toLocaleLowerCase())
      if (duplicate) {
        throw new KnowledgeError('duplicate-title', 'A sibling category already has that title.', 409)
      }
      const requestedLang = options.lang === 'en' || options.lang === 'zh-CN' ? options.lang : undefined
      const lang = requestedLang ?? (cleanParent === null ? 'zh-CN' : state.categories[cleanParent].lang)
      const id = randomUUID()
      const createdAt = nowIso()
      const draft = {
        ...state,
        categories: {
          ...state.categories,
          [id]: {
            id,
            title: cleanTitle,
            parentId: cleanParent,
            lang,
            createdAt,
            updatedAt: createdAt,
            versions: [],
            currentVersion: 0,
          },
        },
      }
      const pathTitle = pathTitles(draft, id).join(' / ')
      const html = withBookCsp(starterHtml({ title: cleanTitle, pathTitle, createdAt, lang }))
      const version = { version: 1, file: 'v1.html', createdAt, bytes: Buffer.byteLength(html, 'utf8') }
      const record = { ...draft.categories[id], versions: [version], currentVersion: 1 }
      const next = { ...draft, categories: { ...draft.categories, [id]: record } }
      try {
        await writeAtomic(bookFile(id, version.file), html)
        await persist(next)
      } catch (error) {
        await rm(path.join(booksDir, id), { recursive: true, force: true }).catch(() => {})
        throw error
      }
      state = next
      return categoryView(state, id)
    })
  }

  async function renameCategory(id, title) {
    return enqueue(async () => {
      await load()
      const category = state.categories[id]
      if (category === undefined) throw new KnowledgeError('not-found', 'Knowledge category was not found.', 404)
      const cleanTitle = validateTitle(title)
      const duplicate = Object.values(state.categories).some(other => other.id !== id
        && other.parentId === category.parentId
        && other.title.toLocaleLowerCase() === cleanTitle.toLocaleLowerCase())
      if (duplicate) {
        throw new KnowledgeError('duplicate-title', 'A sibling category already has that title.', 409)
      }
      if (cleanTitle === category.title) return categoryView(state, id)
      const updated = { ...category, title: cleanTitle, updatedAt: nowIso() }
      const next = { ...state, categories: { ...state.categories, [id]: updated } }
      await persist(next)
      state = next
      return categoryView(state, id)
    })
  }

  async function deleteCategory(id) {
    return enqueue(async () => {
      await load()
      if (state.categories[id] === undefined) {
        throw new KnowledgeError('not-found', 'Knowledge category was not found.', 404)
      }
      const ids = new Set([id])
      let changed = true
      while (changed) {
        changed = false
        for (const category of Object.values(state.categories)) {
          if (category.parentId !== null && ids.has(category.parentId) && !ids.has(category.id)) {
            ids.add(category.id)
            changed = true
          }
        }
      }
      const categories = { ...state.categories }
      for (const removeId of ids) delete categories[removeId]
      const next = { ...state, categories }
      await persist(next)
      state = next
      await Promise.all([...ids].map(removeId => rm(path.join(booksDir, removeId), { recursive: true, force: true }).catch(() => {})))
      return { deleted: [...ids] }
    })
  }

  async function readBook(id, version = undefined) {
    await load()
    const category = state.categories[id]
    if (category === undefined) {
      throw new KnowledgeError('not-found', 'Knowledge category was not found.', 404)
    }
    const record = version === undefined || version === null
      ? category.versions.find(item => item.version === category.currentVersion)
      : category.versions.find(item => item.version === version)
    if (record === undefined) {
      throw new KnowledgeError('not-found', version === undefined
        ? 'The current HTML version was not found.'
        : `Version v${version} was not found.`, 404)
    }
    const file = bookFile(id, record.file)
    let html
    try {
      html = await readFile(file, 'utf8')
    } catch (error) {
      if (error !== null && typeof error === 'object' && error.code === 'ENOENT') {
        throw new KnowledgeError('not-found', `The HTML file for this knowledge book is missing: ${file}`, 404)
      }
      throw error
    }
    return {
      id,
      title: category.title,
      parentId: category.parentId,
      pathTitle: pathTitles(state, id).join(' / '),
      currentVersion: category.currentVersion,
      version: record.version,
      versionCount: category.versions.length,
      updatedAt: category.updatedAt,
      html,
      absolutePath: file,
      relativePath: relativeBookFile(id, record.file),
    }
  }

  /** Write one new version. The caller owns the category queue and has loaded state. */
  async function commitBookHtml(id, html, options = {}) {
    const category = state.categories[id]
    if (category === undefined) {
      throw new KnowledgeError('not-found', 'Knowledge category was not found.', 404)
    }
    const hardened = withBookCsp(validateBookHtml(html))
    const version = category.currentVersion + 1
    const file = `v${version}.html`
    const createdAt = nowIso()
    const note = typeof options.note === 'string' && options.note.trim() !== ''
      ? options.note.trim().slice(0, 500)
      : undefined
    const sessionId = typeof options.sessionId === 'string' && options.sessionId
      ? options.sessionId
      : undefined
    const requestId = typeof options.requestId === 'string' && options.requestId
      ? options.requestId
      : undefined
    const record = {
      version,
      file,
      createdAt,
      bytes: Buffer.byteLength(hardened, 'utf8'),
      ...(note === undefined ? {} : { note }),
      ...(sessionId === undefined ? {} : { sessionId }),
      ...(requestId === undefined ? {} : { requestId }),
    }
    const updated = {
      ...category,
      currentVersion: version,
      updatedAt: createdAt,
      versions: [...category.versions, record],
    }
    const next = { ...state, categories: { ...state.categories, [id]: updated } }
    const target = bookFile(id, file)
    try {
      await writeAtomic(target, hardened)
      await persist(next)
    } catch (error) {
      await rm(target, { force: true }).catch(() => {})
      throw error
    }
    state = next
    return {
      id,
      title: updated.title,
      parentId: updated.parentId,
      pathTitle: pathTitles(state, id).join(' / '),
      version,
      currentVersion: version,
      versionCount: updated.versions.length,
      updatedAt: createdAt,
      absolutePath: target,
      relativePath: relativeBookFile(id, file),
      note: note ?? null,
    }
  }

  /** Find the version produced for one integration request, if it exists. */
  async function findVersionByRequest(id, requestId) {
    await load()
    if (typeof requestId !== 'string' || requestId === '') return undefined
    const category = state.categories[id]
    if (category === undefined) return undefined
    const record = category.versions.findLast(version => version.requestId === requestId)
    return record === undefined
      ? undefined
      : { version: record.version, createdAt: record.createdAt }
  }

  async function saveBook(id, html, options = {}) {
    return enqueue(async () => {
      await load()
      if (state.categories[id] === undefined) {
        throw new KnowledgeError('not-found', 'Knowledge category was not found.', 404)
      }
      return commitBookHtml(id, html, options)
    })
  }

  /**
   * Insert one section fragment before the closing content container and save
   * a new version. This keeps existing HTML untouched and avoids asking the
   * model to regenerate a growing book on every integration.
   */
  async function appendBook(id, fragment, options = {}) {
    return enqueue(async () => {
      await load()
      if (state.categories[id] === undefined) {
        throw new KnowledgeError('not-found', 'Knowledge category was not found.', 404)
      }
      const cleanFragment = validateHtmlFragment(fragment)
      const book = await readBook(id)
      // The starter book carries a visible empty-state block between these
      // markers; the first appended section replaces it.
      const sourceHtml = book.html.replace(
        /<!--\s*knowledge-placeholder-start\s*-->[\s\S]*?<!--\s*knowledge-placeholder-end\s*-->\s*/iu,
        '',
      )
      const lower = sourceHtml.toLowerCase()
      let insertionPoint = lower.lastIndexOf('</main>')
      if (insertionPoint < 0) insertionPoint = lower.lastIndexOf('</body>')
      if (insertionPoint < 0) {
        throw new KnowledgeError('invalid-html', 'The current book has no closing </main> or </body> element to insert before.')
      }
      const merged = `${sourceHtml.slice(0, insertionPoint)}\n${cleanFragment}\n${sourceHtml.slice(insertionPoint)}`
      return commitBookHtml(id, merged, options)
    })
  }

  return {
    dataDir,
    libraryFile,
    booksDir,
    ensureReady,
    listTree,
    categoryInfo,
    createCategory,
    renameCategory,
    deleteCategory,
    readBook,
    saveBook,
    appendBook,
    findVersionByRequest,
  }
}
