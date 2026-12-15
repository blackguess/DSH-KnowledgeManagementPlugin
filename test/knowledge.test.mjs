import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { mkdtemp, rm } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { createApiHandler, createBookHandler, createNodeHandler } from '../lib/api.js'
import { createIntegrator } from '../lib/integrator.js'
import { createKnowledgeStore } from '../lib/store.js'
import { createKnowledgeTools } from '../lib/tools.js'
import { createIntegrationTracker } from '../lib/tracker.js'
import { apply } from '../index.js'

async function tempStore(t) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'dsh-knowledge-test-'))
  t.after(async () => { await rm(dir, { recursive: true, force: true }) })
  const store = createKnowledgeStore({ dataDir: dir })
  await store.ensureReady()
  return { dir, store }
}

function assistantMessage(id, text) {
  return {
    id,
    role: 'assistant',
    content: [{ type: 'text', text }],
    source: { kind: 'model', provider: 'test', model: 'test' },
  }
}

function createEventBus() {
  const sessionListeners = new Set()
  const discardListeners = new Set()
  return {
    subscribeSession(listener) {
      sessionListeners.add(listener)
      return () => { sessionListeners.delete(listener) }
    },
    subscribeDiscard(listener) {
      discardListeners.add(listener)
      return () => { discardListeners.delete(listener) }
    },
    emitSession(session, event) {
      for (const listener of [...sessionListeners]) listener(session, event)
    },
    emitDiscard(agent, message) {
      for (const listener of [...discardListeners]) listener({ agent, message })
    },
    sessionCount: () => sessionListeners.size,
    discardCount: () => discardListeners.size,
  }
}

function fakeAgent({
  store,
  categoryId,
  messageId,
  text,
  save = true,
  delay = 1,
  tracker,
  sessionId = 'fake-session',
  tag = true,
  events,
}) {
  let idle = Promise.resolve()
  const followups = []
  const agent = {
    id: sessionId,
    session: {
      id: sessionId,
      deriveMessages: () => [assistantMessage(messageId, text)],
      snapshotEvents: () => [],
    },
    followup(message) {
      followups.push(message)
      idle = (async () => {
        await new Promise(resolve => setTimeout(resolve, delay))
        if (events !== undefined) {
          events.emitSession(agent.session, { type: 'turn/start', data: { turn: 1 } })
          events.emitSession(agent.session, { type: 'user/message', data: { id: message.id } })
        }
        if (save) {
          const book = await store.readBook(categoryId)
          const next = book.html.replace('</main>', '<section><h2>Test integration</h2><p>Saved by fake agent.</p></section></main>')
          const requestId = tag && tracker !== undefined ? tracker.current(sessionId, categoryId) : undefined
          await store.saveBook(categoryId, next, { note: 'fake agent save', requestId })
        }
        if (events !== undefined) {
          events.emitSession(agent.session, { type: 'turn/end', data: { turn: 1 } })
        }
      })()
    },
    async whenIdle() {
      await idle
    },
  }
  return { agent, followups }
}

test('store creates nested categories, versioned HTML, and deletes the subtree', async (t) => {
  const { dir, store } = await tempStore(t)
  const root = await store.createCategory('机器学习')
  const child = await store.createCategory('深度学习', root.id)
  assert.equal(child.pathTitle, '机器学习 / 深度学习')
  assert.equal(child.currentVersion, 1)
  assert.equal(child.versionCount, 1)

  const tree = store.listTree()
  assert.equal(tree.length, 1)
  assert.equal(tree[0].children.length, 1)
  assert.equal(tree[0].children[0].id, child.id)

  const initial = await store.readBook(child.id)
  assert.match(initial.html, /<html/iu)
  assert.match(initial.html, /深度学习/u)
  assert.equal(initial.html.match(/data-knowledge-book="csp-v1"/gu)?.length, 1)
  assert.ok(existsSync(initial.absolutePath))

  await assert.rejects(
    () => store.createCategory('深度学习', root.id),
    error => error.code === 'duplicate-title',
  )
  await assert.rejects(
    () => store.createCategory('   '),
    error => error.code === 'invalid-title',
  )

  const nextHtml = initial.html.replace('</main>', '<section><h2>梯度下降</h2><p>新的正文。</p></section></main>')
  const saved = await store.saveBook(child.id, nextHtml, { note: 'add gradient descent' })
  assert.equal(saved.version, 2)
  assert.equal(saved.versionCount, 2)
  assert.notEqual(saved.absolutePath, initial.absolutePath)
  assert.ok(existsSync(saved.absolutePath))
  assert.ok(existsSync(initial.absolutePath), 'the previous HTML version stays on disk')

  const current = await store.readBook(child.id)
  assert.equal(current.currentVersion, 2)
  assert.match(current.html, /梯度下降/u)
  assert.equal(current.html.match(/data-knowledge-book="csp-v1"/gu)?.length, 1)
  const old = await store.readBook(child.id, 1)
  assert.equal(old.version, 1)
  assert.doesNotMatch(old.html, /梯度下降/u)

  await assert.rejects(
    () => store.saveBook(child.id, current.html.replace('</main>', '<script>alert(1)</script></main>')),
    error => error.code === 'invalid-html',
  )
  await assert.rejects(
    () => store.saveBook(child.id, '<!DOCTYPE html><html><body>incomplete</body></html>'),
    error => error.code === 'invalid-html',
  )
  await assert.rejects(
    () => store.saveBook(child.id, '<html><head><title>x</title></head><body>x</body></html>'),
    error => error.code === 'invalid-html',
  )
  const appended = await store.appendBook(
    child.id,
    '<section><h2>反向传播</h2><p>链式法则沿计算图反向累积梯度。</p></section>',
    { note: 'append backpropagation' },
  )
  assert.equal(appended.version, 3)
  assert.equal(appended.versionCount, 3)
  assert.ok(existsSync(appended.absolutePath))
  const afterAppend = await store.readBook(child.id)
  assert.equal(afterAppend.currentVersion, 3)
  assert.match(afterAppend.html, /梯度下降/u)
  assert.match(afterAppend.html, /反向传播/u)
  assert.doesNotMatch(afterAppend.html, /这本书还没有内容/u)
  assert.ok(afterAppend.html.indexOf('梯度下降') < afterAppend.html.indexOf('反向传播'))
  assert.match(afterAppend.html, /反向传播<\/h2>[\s\S]*<\/main>/u)
  await assert.rejects(
    () => store.appendBook(child.id, '<section><script>alert(1)</script></section>'),
    error => error.code === 'invalid-html',
  )
  await assert.rejects(
    () => store.appendBook(child.id, '<!DOCTYPE html><html><body>full document</body></html>'),
    error => error.code === 'invalid-html',
  )

  const renamed = await store.renameCategory(root.id, 'AI')
  assert.equal(renamed.pathTitle, 'AI')
  assert.equal((await store.readBook(child.id)).pathTitle, 'AI / 深度学习')

  const result = await store.deleteCategory(root.id)
  assert.deepEqual([...result.deleted].sort(), [root.id, child.id].sort())
  assert.equal(store.listTree().length, 0)
  assert.equal(existsSync(path.join(dir, 'books', root.id)), false)
  assert.equal(existsSync(path.join(dir, 'books', child.id)), false)
})

test('store allows the same child title under different parents', async (t) => {
  const { store } = await tempStore(t)
  const first = await store.createCategory('计算机')
  const second = await store.createCategory('数学')
  const nested = await store.createCategory('基础', first.id)
  const nestedOther = await store.createCategory('基础', second.id)
  assert.equal(nested.pathTitle, '计算机 / 基础')
  assert.equal(nestedOther.pathTitle, '数学 / 基础')
})

test('starter books follow the requested language', async (t) => {
  const { store } = await tempStore(t)
  const english = await store.createCategory('English book', null, { lang: 'en' })
  const englishChild = await store.createCategory('Child chapter', english.id)
  assert.equal(english.lang, 'en')
  assert.equal(englishChild.lang, 'en')
  const html = (await store.readBook(englishChild.id)).html
  assert.match(html, /<html lang="en">/u)
  assert.match(html, /This book has no content yet/u)
  assert.match(html, /Created \d{4}-\d{2}-\d{2}/u)
  assert.doesNotMatch(html, /这本书还没有内容/u)

  const chinese = await store.createCategory('中文书')
  assert.equal(chinese.lang, 'zh-CN')
  assert.match((await store.readBook(chinese.id)).html, /<html lang="zh-CN">/u)
  assert.match((await store.readBook(chinese.id)).html, /这本书还没有内容/u)
})

test('integrator sends one source-tagged followup and reports the new version', async (t) => {
  const { store } = await tempStore(t)
  const category = await store.createCategory('系统设计')
  const tracker = createIntegrationTracker()
  const events = createEventBus()
  const { agent, followups } = fakeAgent({
    store,
    categoryId: category.id,
    messageId: 'message-1',
    text: '缓存穿透可以通过布隆过滤器和空值缓存来缓解。',
    tracker,
    sessionId: 'session-1',
    events,
  })
  const integrator = createIntegrator({
    agents: { get: id => id === 'session-1' ? agent : undefined },
    store,
    ensureReady: store.ensureReady,
    tracker,
    subscribeSessionEvents: events.subscribeSession,
    subscribeInboxDiscarded: events.subscribeDiscard,
  })

  const result = await integrator.integrate({
    sessionId: 'session-1',
    messageId: 'message-1',
    categoryId: category.id,
  })
  assert.equal(result.version, 2)
  assert.equal(result.categoryId, category.id)
  assert.equal(followups.length, 1)
  assert.equal(followups[0].role, 'user')
  assert.equal(followups[0].source.kind, 'knowledge-library')
  assert.equal(followups[0].source.form, 'notice')
  assert.match(followups[0].source.summary, /系统设计/u)
  assert.equal(followups[0].content[0].type, 'text')
  assert.match(followups[0].content[0].text, /系统设计/u)
  assert.match(followups[0].content[0].text, /缓存穿透/u)
  assert.match(followups[0].content[0].text, /knowledge_book_read/u)
  assert.match(followups[0].content[0].text, /knowledge_book_append/u)
  assert.match(followups[0].content[0].text, /knowledge_book_save/u)
  assert.ok((await store.readBook(category.id)).html.includes('Test integration'))
})

test('integrator follows the stored language of an English book', async (t) => {
  const { store } = await tempStore(t)
  const category = await store.createCategory('English notes', null, { lang: 'en' })
  const tracker = createIntegrationTracker()
  const events = createEventBus()
  const { agent, followups } = fakeAgent({
    store,
    categoryId: category.id,
    messageId: 'message-en',
    text: 'A reply in English.',
    tracker,
    sessionId: 'session-en',
    events,
  })
  const integrator = createIntegrator({
    agents: { get: id => id === 'session-en' ? agent : undefined },
    store,
    ensureReady: store.ensureReady,
    tracker,
    subscribeSessionEvents: events.subscribeSession,
    subscribeInboxDiscarded: events.subscribeDiscard,
  })
  const result = await integrator.integrate({
    sessionId: 'session-en',
    messageId: 'message-en',
    categoryId: category.id,
  })
  assert.equal(result.version, 2)
  assert.match(followups[0].content[0].text, /Knowledge library request/u)
  assert.match(followups[0].content[0].text, /Prefer knowledge_book_append/u)
  assert.match(followups[0].source.summary, /Knowledge library integration/u)
})

test('integrator reports a missing save and an unavailable agent', async (t) => {
  const { store } = await tempStore(t)
  const category = await store.createCategory('系统设计')
  const tracker = createIntegrationTracker()
  const events = createEventBus()
  const { agent } = fakeAgent({
    store,
    categoryId: category.id,
    messageId: 'message-1',
    text: 'source',
    save: false,
    tracker,
    sessionId: 'session-1',
    events,
  })
  const noSave = createIntegrator({
    agents: { get: () => agent },
    store,
    ensureReady: store.ensureReady,
    tracker,
    subscribeSessionEvents: events.subscribeSession,
    subscribeInboxDiscarded: events.subscribeDiscard,
  })
  await assert.rejects(
    () => noSave.integrate({ sessionId: 'session-1', messageId: 'message-1', categoryId: category.id }),
    error => error.code === 'integration-not-saved',
  )
  const noAgent = createIntegrator({
    agents: { get: () => undefined },
    store,
    ensureReady: store.ensureReady,
    tracker,
    subscribeSessionEvents: events.subscribeSession,
    subscribeInboxDiscarded: events.subscribeDiscard,
  })
  await assert.rejects(
    () => noAgent.integrate({ sessionId: 'session-x', messageId: 'message-1', categoryId: category.id }),
    error => error.code === 'agent-unavailable',
  )
  await assert.rejects(
    () => noAgent.integrate({ sessionId: 'session-1', messageId: 'message-x', categoryId: category.id }),
    error => error.code === 'agent-unavailable',
  )
})

test('integrator serializes two requests for the same category', async (t) => {
  const { store } = await tempStore(t)
  const category = await store.createCategory('数据库')
  const tracker = createIntegrationTracker()
  const events = createEventBus()
  const order = []
  const makeAgent = (name, sessionId) => {
    let idle = Promise.resolve()
    const agent = {
      id: sessionId,
      session: {
        id: sessionId,
        deriveMessages: () => [assistantMessage('m-' + name, `reply from ${name}`)],
        snapshotEvents: () => [],
      },
      followup(message) {
        order.push(`followup-${name}`)
        idle = (async () => {
          await new Promise(resolve => setTimeout(resolve, 15))
          events.emitSession(agent.session, { type: 'turn/start', data: { turn: 1 } })
          events.emitSession(agent.session, { type: 'user/message', data: { id: message.id } })
          const book = await store.readBook(category.id)
          await store.saveBook(category.id, book.html.replace('</main>', `<section>${name}</section></main>`), {
            requestId: tracker.current(sessionId, category.id),
          })
          order.push(`save-${name}`)
          events.emitSession(agent.session, { type: 'turn/end', data: { turn: 1 } })
        })()
      },
      async whenIdle() {
        await idle
      },
    }
    return agent
  }
  const agentA = makeAgent('a', 'session-a')
  const agentB = makeAgent('b', 'session-b')
  const integrator = createIntegrator({
    agents: { get: id => id === 'session-a' ? agentA : id === 'session-b' ? agentB : undefined },
    store,
    ensureReady: store.ensureReady,
    tracker,
    subscribeSessionEvents: events.subscribeSession,
    subscribeInboxDiscarded: events.subscribeDiscard,
  })
  const first = integrator.integrate({ sessionId: 'session-a', messageId: 'm-a', categoryId: category.id })
  const second = integrator.integrate({ sessionId: 'session-b', messageId: 'm-b', categoryId: category.id })
  const [resultA, resultB] = await Promise.all([first, second])
  assert.equal(resultA.version, 2)
  assert.equal(resultB.version, 3)
  assert.deepEqual(order, ['followup-a', 'save-a', 'followup-b', 'save-b'])
})

test('integrator shares one in-flight request for the same reply and category', async (t) => {
  const { store } = await tempStore(t)
  const category = await store.createCategory('并发去重')
  const tracker = createIntegrationTracker()
  const events = createEventBus()
  const { agent, followups } = fakeAgent({
    store,
    categoryId: category.id,
    messageId: 'message-dup',
    text: 'duplicate request source',
    tracker,
    sessionId: 'session-dup',
    delay: 20,
    events,
  })
  const integrator = createIntegrator({
    agents: { get: id => id === 'session-dup' ? agent : undefined },
    store,
    ensureReady: store.ensureReady,
    tracker,
    subscribeSessionEvents: events.subscribeSession,
    subscribeInboxDiscarded: events.subscribeDiscard,
  })
  const input = { sessionId: 'session-dup', messageId: 'message-dup', categoryId: category.id }
  const [first, second] = await Promise.all([integrator.integrate(input), integrator.integrate(input)])
  assert.equal(first.version, 2)
  assert.equal(second.version, 2)
  assert.equal(followups.length, 1)
  assert.equal((await store.readBook(category.id)).currentVersion, 2)
  const deliberateRepeat = await integrator.integrate(input)
  assert.equal(deliberateRepeat.version, 3)
  assert.equal(followups.length, 2)
})

test('integrator does not accept an unrelated version bump', async (t) => {
  const { store } = await tempStore(t)
  const category = await store.createCategory('系统设计')
  const tracker = createIntegrationTracker()
  const events = createEventBus()
  const { agent } = fakeAgent({
    store,
    categoryId: category.id,
    messageId: 'message-1',
    text: 'source',
    tracker,
    sessionId: 'session-1',
    tag: false,
    events,
  })
  const integrator = createIntegrator({
    agents: { get: () => agent },
    store,
    ensureReady: store.ensureReady,
    tracker,
    subscribeSessionEvents: events.subscribeSession,
    subscribeInboxDiscarded: events.subscribeDiscard,
  })
  await assert.rejects(
    () => integrator.integrate({ sessionId: 'session-1', messageId: 'message-1', categoryId: category.id }),
    error => error.code === 'integration-not-saved',
  )
  assert.equal((await store.readBook(category.id)).currentVersion, 2)
})

test('integrator resolves at its own turn end without waiting for later agent activity', async (t) => {
  const { store } = await tempStore(t)
  const category = await store.createCategory('数据库')
  const tracker = createIntegrationTracker()
  const events = createEventBus()
  let agent
  agent = {
    id: 'session-early',
    session: {
      id: 'session-early',
      deriveMessages: () => [assistantMessage('m-early', 'reply before later turns')],
      snapshotEvents: () => [],
    },
    followup(message) {
      queueMicrotask(async () => {
        events.emitSession(agent.session, { type: 'turn/start', data: { turn: 7 } })
        events.emitSession(agent.session, { type: 'user/message', data: { id: message.id } })
        const requestId = tracker.current('session-early', category.id)
        const book = await store.readBook(category.id)
        await store.saveBook(category.id, book.html.replace('</main>', '<section>early</section></main>'), { requestId })
        events.emitSession(agent.session, { type: 'turn/end', data: { turn: 7 } })
      })
    },
    whenIdle() {
      // A later user turn keeps the whole agent busy; this integration must
      // still resolve when its own turn ends.
      return new Promise(() => {})
    },
  }
  const integrator = createIntegrator({
    agents: { get: id => id === 'session-early' ? agent : undefined },
    store,
    ensureReady: store.ensureReady,
    tracker,
    subscribeSessionEvents: events.subscribeSession,
    subscribeInboxDiscarded: events.subscribeDiscard,
  })
  const result = await integrator.integrate({
    sessionId: 'session-early',
    messageId: 'm-early',
    categoryId: category.id,
  })
  assert.equal(result.version, 2)
  assert.equal(events.sessionCount(), 0)
  assert.equal(events.discardCount(), 0)
  assert.equal(tracker.current('session-early', category.id), undefined)
})

test('integrator does not tag a save from an earlier turn as its own', async (t) => {
  const { store } = await tempStore(t)
  const category = await store.createCategory('并发去重')
  const tracker = createIntegrationTracker()
  const events = createEventBus()
  let agent
  let earlierSaveRequestId = 'not-run'
  agent = {
    id: 'session-busy',
    session: {
      id: 'session-busy',
      deriveMessages: () => [assistantMessage('m-busy', 'source message')],
      snapshotEvents: () => [],
    },
    followup(message) {
      queueMicrotask(async () => {
        // An earlier user turn is still running and saves to the same category.
        const book = await store.readBook(category.id)
        earlierSaveRequestId = tracker.current('session-busy', category.id)
        await store.saveBook(category.id, book.html.replace('</main>', '<section>earlier turn</section></main>'), {
          requestId: earlierSaveRequestId,
        })
        // The integration message then has its own turn, which saves nothing.
        events.emitSession(agent.session, { type: 'turn/start', data: { turn: 2 } })
        events.emitSession(agent.session, { type: 'user/message', data: { id: message.id } })
        events.emitSession(agent.session, { type: 'turn/end', data: { turn: 2 } })
      })
    },
    whenIdle() {
      return new Promise(() => {})
    },
  }
  const integrator = createIntegrator({
    agents: { get: id => id === 'session-busy' ? agent : undefined },
    store,
    ensureReady: store.ensureReady,
    tracker,
    subscribeSessionEvents: events.subscribeSession,
    subscribeInboxDiscarded: events.subscribeDiscard,
  })
  await assert.rejects(
    () => integrator.integrate({ sessionId: 'session-busy', messageId: 'm-busy', categoryId: category.id }),
    error => error.code === 'integration-not-saved',
  )
  assert.equal(earlierSaveRequestId, undefined)
  assert.equal((await store.readBook(category.id)).currentVersion, 2)
  assert.equal(tracker.current('session-busy', category.id), undefined)
})

test('integrator fails fast when its message is discarded and retries cleanly', async (t) => {
  const { store } = await tempStore(t)
  const category = await store.createCategory('取消合并')
  const tracker = createIntegrationTracker()
  const events = createEventBus()
  let calls = 0
  let agent
  agent = {
    id: 'session-discard',
    session: {
      id: 'session-discard',
      deriveMessages: () => [assistantMessage('m-discard', 'source before discard')],
      snapshotEvents: () => [],
    },
    followup(message) {
      calls += 1
      if (calls === 1) {
        queueMicrotask(() => { events.emitDiscard(agent, message) })
        return
      }
      queueMicrotask(async () => {
        events.emitSession(agent.session, { type: 'turn/start', data: { turn: 1 } })
        events.emitSession(agent.session, { type: 'user/message', data: { id: message.id } })
        const requestId = tracker.current('session-discard', category.id)
        const book = await store.readBook(category.id)
        await store.saveBook(category.id, book.html.replace('</main>', '<section>retry saved</section></main>'), { requestId })
        events.emitSession(agent.session, { type: 'turn/end', data: { turn: 1 } })
      })
    },
    whenIdle() {
      return new Promise(() => {})
    },
  }
  const integrator = createIntegrator({
    agents: { get: id => id === 'session-discard' ? agent : undefined },
    store,
    ensureReady: store.ensureReady,
    tracker,
    subscribeSessionEvents: events.subscribeSession,
    subscribeInboxDiscarded: events.subscribeDiscard,
  })
  const input = { sessionId: 'session-discard', messageId: 'm-discard', categoryId: category.id }
  await assert.rejects(
    () => integrator.integrate(input),
    error => error.code === 'integration-cancelled',
  )
  assert.equal(calls, 1)
  assert.equal(events.sessionCount(), 0)
  assert.equal(events.discardCount(), 0)
  assert.equal(tracker.current('session-discard', category.id), undefined)
  const retried = await integrator.integrate(input)
  assert.equal(retried.version, 2)
  assert.equal(calls, 2)
  assert.equal((await store.readBook(category.id)).currentVersion, 2)
})

test('tools share the library store and return tool content', async (t) => {
  const { store } = await tempStore(t)
  const tracker = createIntegrationTracker()
  const tools = createKnowledgeTools({
    store,
    ensureReady: store.ensureReady,
    resolveRequestId: tracker.current,
  })
  const byName = new Map(tools.map(tool => [tool.name, tool]))
  assert.deepEqual([...byName.keys()], ['knowledge_categories', 'knowledge_book_read', 'knowledge_book_append', 'knowledge_book_save'])

  const created = await byName.get('knowledge_categories').execute({ action: 'create', title: '前端' }, {})
  assert.equal(created.category.title, '前端')
  const listed = await byName.get('knowledge_categories').execute({ action: 'list' }, {})
  assert.equal(listed.categories.length, 1)
  assert.match(byName.get('knowledge_categories').output.render({}, listed)[0].text, /前端/u)

  const read = await byName.get('knowledge_book_read').execute({ categoryId: created.category.id }, {})
  assert.equal(read.currentVersion, 1)
  const next = read.html.replace('</main>', '<section>工具保存的内容</section></main>')
  tracker.activate('session-tool', created.category.id, 'req-tool-save')
  const saved = await byName.get('knowledge_book_save').execute({
    categoryId: created.category.id,
    html: next,
    note: 'from the tool',
  }, { agent: { id: 'session-tool' } })
  assert.equal(saved.version, 2)
  assert.equal((await store.findVersionByRequest(created.category.id, 'req-tool-save')).version, 2)
  tracker.deactivate('session-tool', created.category.id, 'req-tool-save')
  assert.match(byName.get('knowledge_book_save').output.render({}, saved)[0].text, /v2/u)
  assert.match((await store.readBook(created.category.id)).html, /工具保存的内容/u)
  tracker.activate('session-tool', created.category.id, 'req-tool-append')
  const appended = await byName.get('knowledge_book_append').execute({
    categoryId: created.category.id,
    fragment: '<section><h2>工具追加的章节</h2></section>',
  }, { agent: { id: 'session-tool' } })
  assert.equal(appended.version, 3)
  assert.equal((await store.findVersionByRequest(created.category.id, 'req-tool-append')).version, 3)
  tracker.deactivate('session-tool', created.category.id, 'req-tool-append')
  assert.match(byName.get('knowledge_book_append').output.render({}, appended)[0].text, /Appended/u)
  assert.match((await store.readBook(created.category.id)).html, /工具追加的章节/u)
})

test('API handler performs library actions and returns coded failures', async (t) => {
  const { store } = await tempStore(t)
  let integrated = null
  const handle = createApiHandler({
    store,
    ensureReady: store.ensureReady,
    integrate: async (input) => {
      integrated = input
      return {
        categoryId: input.categoryId,
        title: 'API',
        pathTitle: 'API',
        version: 2,
        versionCount: 2,
        updatedAt: new Date().toISOString(),
        absolutePath: '/tmp/book.html',
        relativePath: 'books/api/v2.html',
      }
    },
  })
  const post = body => handle(new Request('http://dsh.local/knowledge-library/api', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }))

  const empty = await (await post({ action: 'list' })).json()
  assert.deepEqual(empty, { ok: true, categories: [] })
  const createdResponse = await post({ action: 'create', title: '安全' })
  assert.equal(createdResponse.status, 200)
  const createdBody = await createdResponse.json()
  assert.equal(createdBody.ok, true)
  const categoryId = createdBody.category.id
  const duplicate = await (await post({ action: 'create', title: '安全' })).json()
  assert.equal(duplicate.ok, false)
  assert.equal(duplicate.error.code, 'duplicate-title')
  const english = await (await post({ action: 'create', title: 'Security', locale: 'en-US' })).json()
  assert.equal(english.ok, true)
  assert.equal(english.category.lang, 'en')

  const integratedBody = await (await post({
    action: 'integrate',
    sessionId: 's1',
    messageId: 'm1',
    categoryId,
  })).json()
  assert.equal(integratedBody.ok, true)
  assert.deepEqual(integrated, { sessionId: 's1', messageId: 'm1', categoryId })

  const invalidRequest = await handle(new Request('http://dsh.local/knowledge-library/api', {
    method: 'GET',
  }))
  assert.equal(invalidRequest.status, 405)
  assert.equal((await invalidRequest.json()).error.code, 'request-invalid')

  const book = createBookHandler({ store, ensureReady: store.ensureReady })
  const headers = {}
  let body = null
  const res = {
    statusCode: 0,
    setHeader(name, value) { headers[name] = value },
    end(value) { body = value },
  }
  await book({ method: 'GET', url: `/knowledge-library/book/${categoryId}?v=1` }, res)
  assert.equal(res.statusCode, 200)
  assert.match(headers['content-security-policy'], /default-src 'none'/u)
  assert.match(body, /安全/u)

  const missing = {
    statusCode: 0,
    body: null,
    setHeader() {},
    end(value) { missing.body = value },
  }
  await book({ method: 'GET', url: '/knowledge-library/book/not-found' }, missing)
  assert.equal(missing.statusCode, 404)
  assert.match(missing.body, /not found/iu)
})

test('node adapter delivers the POST JSON route', async (t) => {
  const { store } = await tempStore(t)
  const nodeHandler = createNodeHandler(createApiHandler({
    store,
    ensureReady: store.ensureReady,
    integrate: async () => { throw new Error('not used') },
  }))
  const server = createServer((req, res) => { void nodeHandler(req, res) })
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve))
  t.after(() => new Promise(resolve => server.close(resolve)))
  const address = server.address()
  assert.notEqual(address, null)
  const url = `http://127.0.0.1:${address.port}/knowledge-library/api`
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'create', title: '测试分类' }),
  })
  assert.equal(response.status, 200)
  const created = await response.json()
  assert.equal(created.ok, true)
  assert.equal(created.category.title, '测试分类')
  const listing = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action: 'list' }),
  }).then(result => result.json())
  assert.equal(listing.categories.length, 1)
  const rejected = await fetch(url, { method: 'GET' })
  assert.equal(rejected.status, 405)
  assert.equal((await rejected.json()).error.code, 'request-invalid')
})

test('registered webServer routes match the browser paths', async (t) => {
  const { dir } = await tempStore(t)
  const routes = []
  const registeredTools = []
  const fakeContext = {
    tools: {
      register(tool) {
        registeredTools.push(tool.name)
        return () => {}
      },
    },
    effect(operation) {
      return operation()
    },
    inject(dependencies, callback) {
      if (dependencies.includes('webServer') && dependencies.includes('agents')) {
        callback({
          webServer: {
            register(route) {
              routes.push(route)
              return () => {}
            },
          },
          agents: { get: () => undefined },
          effect(operation) {
            return operation()
          },
        })
      }
    },
  }
  apply(fakeContext, { dataDir: dir })
  assert.deepEqual(registeredTools, [
    'knowledge_categories',
    'knowledge_book_read',
    'knowledge_book_append',
    'knowledge_book_save',
  ])
  const api = routes.find(route => route.path === '/knowledge-library/api')
  const book = routes.find(route => route.path.startsWith('/knowledge-library/book'))
  assert.equal(api.kind, 'exact')
  assert.equal(book.kind, 'prefix')
  // WebServer prefix routes match p and p/<anything>, never p with a trailing
  // slash plus an id. This catches a route that would fall through to the SPA.
  const prefixMatches = (prefix, pathname) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  assert.equal(prefixMatches(book.path, '/knowledge-library/book/abc'), true)
  assert.equal(prefixMatches(book.path, '/knowledge-library/book'), true)
  assert.equal(prefixMatches(book.path, '/knowledge-library/other'), false)
})
