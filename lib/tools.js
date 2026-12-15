/** Agent tools for the same knowledge library the reply action writes to. */

const OUTPUT_SCHEMA = { type: 'object', additionalProperties: true }

function argsObject(args) {
  return args !== null && typeof args === 'object' && !Array.isArray(args) ? args : {}
}

function requiredString(args, name, max = 2000) {
  const value = args[name]
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${name} is required and must be a non-empty string`)
  }
  const trimmed = value.trim()
  if (trimmed.length > max) throw new Error(`${name} must be at most ${max} characters`)
  return trimmed
}

function asText(text) {
  return [{ type: 'text', text }]
}

function formatCategoriesResult(value) {
  if (value.action === 'list') {
    return `Knowledge categories (JSON):\n${JSON.stringify(value.categories ?? [], null, 2)}`
  }
  if (value.action === 'create') {
    return `Created knowledge category "${value.category.pathTitle}" (categoryId: ${value.category.id}).`
  }
  if (value.action === 'rename') {
    return `Renamed knowledge category to "${value.category.pathTitle}" (categoryId: ${value.category.id}).`
  }
  if (value.action === 'delete') {
    return `Deleted ${value.deleted.length} knowledge categories and their HTML files.`
  }
  return JSON.stringify(value)
}

export function createKnowledgeTools({ store, ensureReady, resolveRequestId }) {
  const categories = {
    name: 'knowledge_categories',
    description: 'List, create, rename, or delete knowledge categories in the local knowledge library. Each category is a book stored as versioned HTML; categories may contain subcategories. Delete also removes all subcategories and their HTML files. The same library backs the "Save to knowledge" button.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        action: {
          type: 'string',
          enum: ['list', 'create', 'rename', 'delete'],
          description: 'The operation to perform.',
        },
        categoryId: {
          type: 'string',
          description: 'Target category id. Required for rename and delete.',
        },
        title: {
          type: 'string',
          description: 'Category display name, at most 80 characters. Required for create and rename.',
        },
        parentId: {
          type: 'string',
          description: 'Existing parent category id when creating a subcategory; omit for a top-level category.',
        },
        language: {
          type: 'string',
          enum: ['zh-CN', 'en'],
          description: 'Language for the new book. Optional; a subcategory inherits its parent\'s language, and a top-level category defaults to zh-CN.',
        },
      },
      required: ['action'],
    },
    output: {
      schema: OUTPUT_SCHEMA,
      render: (_args, value) => asText(formatCategoriesResult(value)),
    },
    async execute(args) {
      const input = argsObject(args)
      if (typeof input.action !== 'string') throw new Error('action is required')
      await ensureReady()
      if (input.action === 'list') {
        return { action: 'list', categories: store.listTree() }
      }
      if (input.action === 'create') {
        const title = requiredString(input, 'title', 80)
        const parentId = typeof input.parentId === 'string' && input.parentId.trim() !== ''
          ? input.parentId.trim()
          : null
        const lang = input.language === 'en' || input.language === 'zh-CN' ? input.language : undefined
        return { action: 'create', category: await store.createCategory(title, parentId, { lang }) }
      }
      if (input.action === 'rename') {
        const categoryId = requiredString(input, 'categoryId', 200)
        const title = requiredString(input, 'title', 80)
        return { action: 'rename', category: await store.renameCategory(categoryId, title) }
      }
      if (input.action === 'delete') {
        const categoryId = requiredString(input, 'categoryId', 200)
        return { action: 'delete', deleted: (await store.deleteCategory(categoryId)).deleted }
      }
      throw new Error('action must be one of: list, create, rename, delete')
    },
  }

  const bookRead = {
    name: 'knowledge_book_read',
    description: 'Read a knowledge category\'s current HTML book, including its id, path, current version, and absolute file path. Read before integrating new material into this category.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        categoryId: {
          type: 'string',
          description: 'The category whose current book HTML to read.',
        },
      },
      required: ['categoryId'],
    },
    output: {
      schema: OUTPUT_SCHEMA,
      render: (_args, value) => asText(
        `Knowledge book: ${value.pathTitle}\ncategoryId: ${value.id}\nversion: v${value.currentVersion}\nfile: ${value.absolutePath}\n\n${value.html}`,
      ),
    },
    async execute(args) {
      const input = argsObject(args)
      const categoryId = requiredString(input, 'categoryId', 200)
      await ensureReady()
      return store.readBook(categoryId)
    },
  }

  const bookAppend = {
    name: 'knowledge_book_append',
    description: 'Append a new complete section to a knowledge category\'s current HTML book and save it as a new version. This is the preferred way to integrate a reply: pass only the new section markup (for example <section><h2>...</h2><p>...</p></section>), not a full document. The plugin inserts the fragment before the closing </main> (or </body>) element, preserving every existing section. Document-level tags and scripts are rejected. If the book has a table of contents that must be updated, integrate with knowledge_book_save instead.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        categoryId: {
          type: 'string',
          description: 'The category whose book receives the new section.',
        },
        fragment: {
          type: 'string',
          description: 'Complete new section markup, such as <section><h2>Heading</h2><p>Paragraph</p></section>. Do not include <!DOCTYPE>, <html>, <head>, <body>, or scripts.',
        },
        note: {
          type: 'string',
          description: 'Optional short change note stored with this version.',
        },
      },
      required: ['categoryId', 'fragment'],
    },
    output: {
      schema: OUTPUT_SCHEMA,
      render: (_args, value) => asText(
        `Appended a new section to "${value.pathTitle}" as v${value.version} (${value.versionCount} versions total) at ${value.absolutePath}.`,
      ),
    },
    async execute(args, exec) {
      const input = argsObject(args)
      const categoryId = requiredString(input, 'categoryId', 200)
      if (typeof input.fragment !== 'string') throw new Error('fragment is required and must be a string')
      const note = typeof input.note === 'string' ? input.note : undefined
      const sessionId = exec !== null && typeof exec === 'object' && exec.agent !== undefined
        ? exec.agent.id
        : undefined
      const requestId = typeof resolveRequestId === 'function' && sessionId !== undefined
        ? resolveRequestId(sessionId, categoryId)
        : undefined
      await ensureReady()
      return store.appendBook(categoryId, input.fragment, { note, sessionId, requestId })
    },
  }

  const bookSave = {
    name: 'knowledge_book_save',
    description: 'Save a new HTML version of a knowledge category from a complete document. The html argument must be the COMPLETE final document (including <html>, <head>, and <body>), not a patch or fragment. Scripts and active embeds are rejected. A new version file is created and previous versions stay intact. Prefer knowledge_book_append for normal additions; use this tool when restructuring the book or updating a table of contents.',
    parameters: {
      type: 'object',
      additionalProperties: false,
      properties: {
        categoryId: {
          type: 'string',
          description: 'The category to save a new version of.',
        },
        html: {
          type: 'string',
          description: 'The complete final HTML document, with all styles inline and no scripts.',
        },
        note: {
          type: 'string',
          description: 'Optional short change note stored with this version.',
        },
      },
      required: ['categoryId', 'html'],
    },
    output: {
      schema: OUTPUT_SCHEMA,
      render: (_args, value) => asText(
        `Saved "${value.pathTitle}" as v${value.version} (${value.versionCount} versions total) at ${value.absolutePath}.`,
      ),
    },
    async execute(args, exec) {
      const input = argsObject(args)
      const categoryId = requiredString(input, 'categoryId', 200)
      if (typeof input.html !== 'string') throw new Error('html is required and must be a string')
      const note = typeof input.note === 'string' ? input.note : undefined
      const sessionId = exec !== null && typeof exec === 'object' && exec.agent !== undefined
        ? exec.agent.id
        : undefined
      const requestId = typeof resolveRequestId === 'function' && sessionId !== undefined
        ? resolveRequestId(sessionId, categoryId)
        : undefined
      await ensureReady()
      return store.saveBook(categoryId, input.html, { note, sessionId, requestId })
    },
  }

  return [categories, bookRead, bookAppend, bookSave]
}
