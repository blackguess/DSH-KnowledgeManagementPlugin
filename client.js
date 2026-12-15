window.__ModuleLoader__.load({
  id: '@local/dsh-knowledge-manager',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useCallback, useEffect, useId, useMemo, useRef, useState } = React

    const NS = 'knowledge-library'
    const API_BASE = '/knowledge-library/api'

    const ZH = {
      'action.save': '存入知识库',
      'action.pending': '正在整理…',
      'dialog.title': '存入知识库',
      'dialog.subtitle': '选择或新建一个知识分类。确认后由当前会话的 agent 把这条回复整理进分类的 HTML 书籍，并生成一个新版本。',
      'dialog.newTop': '新建分类',
      'dialog.countSuffix': '个分类',
      'dialog.countOne': '个分类',
      'dialog.loading': '正在加载分类…',
      'dialog.loadFailed': '无法加载知识分类。',
      'dialog.retry': '重试',
      'dialog.empty': '还没有知识分类。新建一个分类后即可选择。',
      'common.close': '关闭',
      'common.cancel': '取消',
      'common.create': '创建',
      'common.save': '保存',
      'common.saving': '保存中…',
      'tree.aria': '知识分类',
      'selection.label': '已选择',
      'selection.addChild': '新建子分类',
      'selection.rename': '重命名',
      'selection.delete': '删除',
      'selection.openBook': '打开当前 HTML',
      'form.newRoot': '新建知识分类',
      'form.newChild': '新建子分类',
      'form.rename': '重命名分类',
      'form.name': '分类名称',
      'form.namePlaceholder': '例如：机器学习笔记',
      'delete.title': '删除分类',
      'delete.warning': '删除后，它的所有子分类和 HTML 文件也会被删除，且无法恢复。',
      'delete.confirm': '确认删除',
      'delete.back': '返回',
      'footer.noSelection': '请选择一个分类。',
      'footer.integrate': '整合并生成 HTML',
      'footer.integrating': '正在调用 agent 整理…',
      'progress.title': '正在调用 agent 整理这条回复',
      'progress.body': 'agent 会读取当前 HTML、整合内容并保存为新版本。完成后这里会显示结果。',
      'progress.hint': '可以关闭此窗口，agent 会在对话中继续完成。',
      'success.title': '已生成新的 HTML',
      'success.category': '分类',
      'success.version': '版本',
      'success.file': '文件',
      'success.open': '打开 HTML',
      'success.done': '完成',
      'error.network': '无法连接插件服务。请确认插件已启用并刷新页面。',
      'error.generic': '操作失败，请稍后重试。',
      'error.invalidTitle': '分类名称无效。',
      'error.duplicateTitle': '同一级下已经有同名分类。',
      'error.notFound': '分类不存在，可能已被删除。',
      'error.agentUnavailable': '当前会话的 agent 未运行。请重新打开这个会话后再试。',
      'error.messageNotFound': '找不到这条助手回复，可能已被压缩或移除。请换一条回复重试。',
      'error.messageEmpty': '这条回复没有可整理的文字内容。',
      'error.integrationNotSaved': 'agent 已返回，但没有保存新的 HTML 版本。请查看对话中的说明后重试。',
      'error.integrationCancelled': '整合请求在 agent 开始处理前被取消或移除了，请重试。',
      'error.invalidHtml': 'HTML 无效：需要完整的 HTML 文档，且不能包含脚本。',
      'error.invalidRequest': '请求无效。',
      'form.emptyName': '分类名称不能为空。',
      'form.longName': '分类名称不能超过 80 个字符。',
    }

    const EN = {
      'action.save': 'Save to knowledge',
      'action.pending': 'Integrating…',
      'dialog.title': 'Save to knowledge',
      'dialog.subtitle': 'Choose or create a knowledge category. The current session\'s agent will integrate this reply into the category\'s HTML book and generate a new version.',
      'dialog.newTop': 'New category',
      'dialog.countSuffix': 'categories',
      'dialog.countOne': 'category',
      'dialog.loading': 'Loading categories…',
      'dialog.loadFailed': 'Could not load knowledge categories.',
      'dialog.retry': 'Retry',
      'dialog.empty': 'No knowledge categories yet. Create one to get started.',
      'common.close': 'Close',
      'common.cancel': 'Cancel',
      'common.create': 'Create',
      'common.save': 'Save',
      'common.saving': 'Saving…',
      'tree.aria': 'Knowledge categories',
      'selection.label': 'Selected',
      'selection.addChild': 'New subcategory',
      'selection.rename': 'Rename',
      'selection.delete': 'Delete',
      'selection.openBook': 'Open current HTML',
      'form.newRoot': 'New knowledge category',
      'form.newChild': 'New subcategory',
      'form.rename': 'Rename category',
      'form.name': 'Category name',
      'form.namePlaceholder': 'For example: Machine learning notes',
      'delete.title': 'Delete category',
      'delete.warning': 'Deleting it also removes all of its subcategories and HTML files. This cannot be undone.',
      'delete.confirm': 'Delete',
      'delete.back': 'Back',
      'footer.noSelection': 'Select a category.',
      'footer.integrate': 'Integrate and generate HTML',
      'footer.integrating': 'Asking the agent…',
      'progress.title': 'Asking the agent to integrate this reply',
      'progress.body': 'The agent reads the current HTML, integrates the reply, and saves a new version. The result will appear here when it finishes.',
      'progress.hint': 'You can close this window; the agent will finish in the conversation.',
      'success.title': 'New HTML generated',
      'success.category': 'Category',
      'success.version': 'Version',
      'success.file': 'File',
      'success.open': 'Open HTML',
      'success.done': 'Done',
      'error.network': 'Could not reach the plugin service. Make sure the plugin is enabled and refresh the page.',
      'error.generic': 'The operation failed. Try again.',
      'error.invalidTitle': 'The category name is invalid.',
      'error.duplicateTitle': 'A category with that name already exists at this level.',
      'error.notFound': 'The category no longer exists.',
      'error.agentUnavailable': 'The agent for this session is not running. Reopen the session and try again.',
      'error.messageNotFound': 'This assistant reply could not be found. It may have been compacted or removed. Try another reply.',
      'error.messageEmpty': 'This reply has no text to integrate.',
      'error.integrationNotSaved': 'The agent finished without saving a new HTML version. Review its reply in the conversation and try again.',
      'error.integrationCancelled': 'The integration request was cancelled or removed before the agent started it. Try again.',
      'error.invalidHtml': 'Invalid HTML: a complete document without scripts is required.',
      'error.invalidRequest': 'The request is invalid.',
      'form.emptyName': 'The category name cannot be empty.',
      'form.longName': 'The category name must be 80 characters or fewer.',
    }

    const ERROR_KEYS = {
      'invalid-title': 'error.invalidTitle',
      'duplicate-title': 'error.duplicateTitle',
      'not-found': 'error.notFound',
      'agent-unavailable': 'error.agentUnavailable',
      'message-not-found': 'error.messageNotFound',
      'message-empty': 'error.messageEmpty',
      'integration-not-saved': 'error.integrationNotSaved',
      'integration-cancelled': 'error.integrationCancelled',
      'invalid-html': 'error.invalidHtml',
      'request-invalid': 'error.invalidRequest',
      'request-too-large': 'error.invalidRequest',
      network: 'error.network',
      'form-empty': 'form.emptyName',
      'form-long': 'form.longName',
    }

    const CSS = `
.km-action {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  height: calc(28px + var(--dsh-content-font-delta, 0px));
  padding: 0 7px;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-tertiary);
  font: inherit;
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
}
.km-action svg {
  flex: none;
  width: calc(15px + var(--dsh-content-font-delta, 0px));
  height: calc(15px + var(--dsh-content-font-delta, 0px));
}
@media (hover: hover) {
  .km-action:hover {
    background: var(--dsw-alias-interactive-bg-hover);
    color: var(--dsw-alias-label-secondary);
  }
}
.km-dialog {
  width: min(620px, calc(100vw - 32px));
  max-width: none;
  max-height: min(760px, calc(100vh - 48px));
  max-height: min(760px, calc(100dvh - 48px));
  margin: auto;
  padding: 0;
  overflow: hidden;
  border: none;
  border-radius: var(--dsw-radius-panel);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  box-shadow: var(--dsw-elevation-prominent);
  animation: km-dialog-enter var(--ds-transition-duration, 160ms) var(--ds-ease-in-out, ease);
}
.km-dialog::backdrop {
  background: var(--dsw-alias-bg-mask-1);
  backdrop-filter: var(--dsw-mask-blur);
}
@keyframes km-dialog-enter {
  from { opacity: 0; }
  to { opacity: 1; }
}
.km-panel {
  display: flex;
  flex-direction: column;
  max-height: inherit;
  min-height: 0;
}
.km-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
  padding: 22px 24px 12px;
}
.km-title-wrap { min-width: 0; }
.km-title {
  margin: 0;
  font-size: 16px;
  line-height: 24px;
  font-weight: 500;
  color: var(--dsw-alias-label-primary);
}
.km-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-secondary);
}
.km-close {
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
}
@media (hover: hover) {
  .km-close:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
}
.km-body {
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  padding: 8px 24px 16px;
}
.km-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}
.km-toolbar-note {
  min-width: 0;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.km-tree {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-height: 60px;
  padding: 6px 6px 8px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-base);
}
.km-row-select {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 100%;
  min-width: 0;
  min-height: 34px;
  padding: 6px 10px;
  border: none;
  border-radius: var(--dsw-radius-sm);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 14px;
  line-height: 20px;
  text-align: left;
  cursor: pointer;
}
@media (hover: hover) {
  .km-row-select:hover { background: var(--dsw-alias-interactive-bg-hover); }
}
.km-row-select[aria-pressed='true'] {
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 12%, transparent);
}
.km-row-select:disabled { cursor: default; opacity: 0.6; }
.km-row-icon {
  flex: none;
  display: inline-flex;
  color: var(--dsw-alias-label-secondary);
}
.km-row-select[aria-pressed='true'] .km-row-icon { color: var(--dsw-alias-brand-primary); }
.km-row-title {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.km-row-meta {
  flex: none;
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-tertiary);
}
.km-selection {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 10px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-base);
}
.km-selection--stacked {
  display: block;
}
.km-selection-info { min-width: 0; flex: 1; }
.km-selection-label {
  display: block;
  font-size: 11px;
  line-height: 16px;
  color: var(--dsw-alias-label-tertiary);
}
.km-selection-path {
  display: block;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-primary);
}
.km-book-link {
  display: inline-block;
  margin-top: 2px;
  color: var(--dsw-alias-brand-primary);
  font-size: 12px;
  line-height: 18px;
  text-decoration: none;
}
@media (hover: hover) {
  .km-book-link:hover { text-decoration: underline; }
}
.km-selection-actions {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.km-form {
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin-bottom: 10px;
  padding: 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-base);
}
.km-form-title { font-size: 13px; line-height: 20px; font-weight: 500; }
.km-field { display: flex; flex-direction: column; gap: 4px; }
.km-field-label { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.km-input {
  box-sizing: border-box;
  width: 100%;
  height: 32px;
  padding: 0 8px;
  border: 0.5px solid var(--dsw-alias-border-l4);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 14px;
  line-height: 22px;
}
.km-input::placeholder { color: var(--dsw-alias-label-tertiary); }
.km-input:focus { outline: none; border-color: var(--dsw-alias-state-business-primary); }
@media (pointer: coarse) {
  .km-input { font-size: 16px; }
}
.km-form-actions { display: flex; gap: 8px; }
.km-btn {
  box-sizing: border-box;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  height: 36px;
  padding: 0 14px;
  border: none;
  border-radius: var(--dsw-radius-md);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 14px;
  line-height: 22px;
  text-decoration: none;
  white-space: nowrap;
  cursor: pointer;
}
.km-btn--sm {
  height: 28px;
  padding: 0 10px;
  border-radius: var(--dsw-radius-sm);
  font-size: 12px;
  line-height: 18px;
}
.km-btn--primary {
  background: var(--dsw-alias-button-primary-fill);
  color: var(--dsw-alias-label-primary-foreground);
}
@media (hover: hover) {
  .km-btn--primary:hover:not(:disabled) { background: var(--dsw-alias-button-primary-hover); }
  .km-btn--ghost:hover:not(:disabled),
  .km-btn--outline:hover:not(:disabled) { background: var(--dsw-alias-interactive-bg-hover); }
}
.km-btn--outline {
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) var(--dsh-button-outline-color, var(--dsw-alias-border-l3));
}
.km-btn--danger {
  color: var(--dsw-alias-state-error-primary);
  box-shadow: inset 0 0 0 var(--dsh-hairline-width, 0.5px) color-mix(in srgb, var(--dsw-alias-state-error-primary) 35%, transparent);
}
@media (hover: hover) {
  .km-btn--danger:hover:not(:disabled) {
    background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);
  }
}
.km-btn:disabled { cursor: not-allowed; opacity: 0.4; }
.km-action:focus-visible,
.km-close:focus-visible,
.km-book-link:focus-visible,
.km-btn:focus-visible,
.km-row-select:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 2px;
}
.km-title:focus { outline: none; }
.km-success-title:focus-visible {
  outline: 2px solid var(--dsw-alias-brand-primary);
  outline-offset: 2px;
}
.km-error {
  margin-top: 8px;
  color: var(--dsw-alias-state-error-primary);
  font-size: 12px;
  line-height: 18px;
  overflow-wrap: anywhere;
}
.km-empty {
  padding: 28px 16px;
  text-align: center;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
  line-height: 20px;
}
.km-loading {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 72px;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
}
.km-spinner {
  flex: none;
  display: inline-block;
  width: 14px;
  height: 14px;
  border: 2px solid color-mix(in srgb, currentColor 25%, transparent);
  border-top-color: currentColor;
  border-radius: 50%;
  animation: km-spin 800ms linear infinite;
}
@keyframes km-spin { to { transform: rotate(360deg); } }
.km-progress {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  margin-top: 10px;
  padding: 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-base);
}
.km-progress .km-spinner { margin-top: 2px; color: var(--dsw-alias-brand-primary); }
.km-progress-title { font-size: 13px; line-height: 20px; font-weight: 500; }
.km-progress-body { margin-top: 2px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.km-progress-hint { margin-top: 4px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
.km-confirm-title { font-size: 13px; line-height: 20px; font-weight: 500; overflow-wrap: anywhere; }
.km-confirm-body { margin: 4px 0 10px; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-secondary); }
.km-footer {
  flex: none;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 14px 24px 18px;
  border-top: 1px solid var(--dsw-alias-border-l1);
}
.km-footer-hint {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}
.km-footer-actions { flex: none; display: flex; gap: 8px; }
.km-success {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  padding: 18px 24px 26px;
  text-align: center;
}
.km-success-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: color-mix(in srgb, var(--dsw-alias-state-success-primary) 14%, transparent);
  color: var(--dsw-alias-state-success-primary);
}
.km-success-title {
  margin: 0;
  font-size: 16px;
  line-height: 24px;
  font-weight: 500;
}
.km-success-meta {
  width: 100%;
  margin: 0;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-base);
  text-align: left;
}
.km-meta-row {
  display: flex;
  align-items: baseline;
  gap: 10px;
  padding: 3px 0;
}
.km-meta-row dt {
  flex: none;
  width: 60px;
  color: var(--dsw-alias-label-tertiary);
  font-size: 12px;
  line-height: 18px;
}
.km-meta-row dd {
  flex: 1;
  min-width: 0;
  margin: 0;
  font-size: 13px;
  line-height: 20px;
  overflow-wrap: anywhere;
}
.km-meta-row code {
  font-family: ui-monospace, SFMono-Regular, Consolas, monospace;
  font-size: 12px;
  line-height: 18px;
}
.km-success-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px; }
@media (max-width: 640px) {
  .km-action { padding: 6px; }
  .km-action-label { display: none; }
  .km-dialog {
    width: calc(100vw - 20px);
    max-height: calc(100vh - 24px);
    max-height: calc(100dvh - 24px);
  }
  .km-header { padding: 16px 16px 10px; }
  .km-body { padding: 8px 14px 14px; }
  .km-footer { padding: 12px 14px 14px; align-items: flex-start; flex-direction: column; }
  .km-footer-hint { width: 100%; }
  .km-footer-actions { width: 100%; justify-content: flex-end; }
  .km-selection { align-items: flex-start; flex-direction: column; }
  .km-selection-actions { width: 100%; }
  .km-success { padding: 12px 16px 20px; }
}
@media (prefers-reduced-motion: reduce) {
  .km-dialog { animation: none; }
  .km-spinner { animation-duration: 1.8s; }
}
`

    function errorText(t, error) {
      if (error !== null && typeof error === 'object') {
        if (typeof error.code === 'string' && ERROR_KEYS[error.code] !== undefined) {
          return t(ERROR_KEYS[error.code])
        }
        if (typeof error.message === 'string' && error.message !== '') return error.message
      }
      return t('error.generic')
    }

    async function request(action, payload) {
      let response
      try {
        response = await fetch(API_BASE, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ action, ...payload }),
        })
      } catch {
        const error = new Error('network request failed')
        error.code = 'network'
        throw error
      }
      let data = null
      try {
        data = await response.json()
      } catch {
        // A non-JSON refusal, such as an authentication response from the
        // carrier, is presented as an unreachable plugin service.
      }
      if (!response.ok || data === null || data.ok !== true) {
        const failure = new Error(
          data !== null && data.error !== undefined && data.error !== null
            ? String(typeof data.error === 'string' ? data.error : data.error.message ?? 'request failed')
            : `request failed with HTTP ${response.status}`,
        )
        if (data !== null && data.error !== undefined && data.error !== null
          && typeof data.error === 'object' && typeof data.error.code === 'string') {
          failure.code = data.error.code
        } else {
          failure.code = 'network'
        }
        throw failure
      }
      return data
    }

    function flattenTree(nodes, depth = 0, output = []) {
      if (!Array.isArray(nodes)) return output
      for (const node of nodes) {
        if (node === null || typeof node !== 'object') continue
        output.push({ ...node, depth })
        flattenTree(node.children, depth + 1, output)
      }
      return output
    }

    function containsNode(nodes, id) {
      if (!Array.isArray(nodes)) return false
      for (const node of nodes) {
        if (node === null || typeof node !== 'object') continue
        if (node.id === id || containsNode(node.children, id)) return true
      }
      return false
    }

    function BookPlusIcon({ size = 20 }) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 20 20',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
      },
      h('path', { d: 'M4.4 4.3c0-.8.6-1.4 1.4-1.4h8.4c.8 0 1.4.6 1.4 1.4v12.8H5.8c-.8 0-1.4-.6-1.4-1.4V4.3Z' }),
      h('path', { d: 'M4.4 14.2c0-.8.6-1.4 1.4-1.4h8.8' }),
      h('path', { d: 'M10 6.1v4.2M7.9 8.2h4.2' }))
    }

    function BookIcon({ size = 16 }) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 20 20',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.5,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
      },
      h('path', { d: 'M4.2 4.4c0-.7.6-1.2 1.2-1.2h8.4c.7 0 1.2.5 1.2 1.2v11.4H5.4c-.7 0-1.2-.5-1.2-1.2V4.4Z' }),
      h('path', { d: 'M4.2 14.8c0-.7.5-1.2 1.2-1.2h8.6' }))
    }

    function CloseIcon() {
      return h('svg', {
        width: 16,
        height: 16,
        viewBox: '0 0 20 20',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.6,
        strokeLinecap: 'round',
        'aria-hidden': 'true',
      }, h('path', { d: 'M5 5l10 10M15 5 5 15' }))
    }

    function CheckIcon() {
      return h('svg', {
        width: 24,
        height: 24,
        viewBox: '0 0 20 20',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': 'true',
      }, h('path', { d: 'M4 10.4l3.7 3.7L16 5.8' }))
    }

    function Spinner() {
      return h('span', { className: 'km-spinner', 'aria-hidden': 'true' })
    }

    function CategoryDialog({ t, onClose, integration, onStartIntegration, getLocaleId }) {
      const [tree, setTree] = useState([])
      const [loading, setLoading] = useState(true)
      const [loadError, setLoadError] = useState(null)
      const [selectedId, setSelectedId] = useState(integration?.categoryId ?? null)
      const [editing, setEditing] = useState(null)
      const [confirmDelete, setConfirmDelete] = useState(false)
      const [formError, setFormError] = useState(null)
      const [actionError, setActionError] = useState(null)
      const [busyAction, setBusyAction] = useState(null)
      const integrating = integration?.status === 'pending'
      const success = integration?.status === 'success' ? integration.result : null
      const integrationError = integration?.status === 'error' ? integration.error : null
      const dialogRef = useRef(null)
      const titleRef = useRef(null)
      const successHeadingRef = useRef(null)
      const refreshSequence = useRef(0)
      const alive = useRef(true)
      const titleId = useId()
      const subtitleId = useId()

      useEffect(() => {
        alive.current = true
        return () => { alive.current = false }
      }, [])

      const closeDialog = useCallback(() => {
        const dialog = dialogRef.current
        if (dialog !== null && dialog.open) {
          try {
            dialog.close()
          } catch {
            // The dialog is unmounted immediately after this callback.
          }
        }
        onClose()
      }, [onClose])

      useEffect(() => {
        const dialog = dialogRef.current
        if (dialog === null) return
        if (typeof dialog.showModal === 'function') {
          if (!dialog.open) dialog.showModal()
        } else {
          dialog.setAttribute('open', '')
        }
        if (titleRef.current !== null) titleRef.current.focus()
      }, [])

      const refresh = useCallback(async (nextSelectedId = undefined) => {
        const sequence = ++refreshSequence.current
        setLoading(true)
        setLoadError(null)
        try {
          const data = await request('list', {})
          if (!alive.current || sequence !== refreshSequence.current) return
          const categories = Array.isArray(data.categories) ? data.categories : []
          setTree(categories)
          setSelectedId((previous) => {
            const wanted = nextSelectedId === undefined ? previous : nextSelectedId
            return wanted !== null && wanted !== undefined && containsNode(categories, wanted) ? wanted : null
          })
        } catch (error) {
          if (!alive.current || sequence !== refreshSequence.current) return
          setLoadError(error)
        } finally {
          if (alive.current && sequence === refreshSequence.current) setLoading(false)
        }
      }, [])

      useEffect(() => {
        void refresh()
      }, [refresh])

      const flat = useMemo(() => flattenTree(tree), [tree])
      const byId = useMemo(() => new Map(flat.map(node => [node.id, node])), [flat])
      const selected = selectedId === null ? undefined : byId.get(selectedId)
      const busy = busyAction !== null || integrating

      useEffect(() => {
        if (success === null) return
        const heading = successHeadingRef.current
        if (heading !== null) heading.focus()
      }, [success])

      const selectCategory = useCallback((id) => {
        setSelectedId(id)
        setEditing(null)
        setConfirmDelete(false)
        setFormError(null)
        setActionError(null)
      }, [])

      const beginCreate = useCallback((parentId) => {
        setEditing({ mode: 'create', parentId: parentId ?? null, value: '' })
        setConfirmDelete(false)
        setFormError(null)
        setActionError(null)
      }, [])

      const beginRename = useCallback(() => {
        if (selected === undefined) return
        setEditing({ mode: 'rename', categoryId: selected.id, value: selected.title })
        setConfirmDelete(false)
        setFormError(null)
        setActionError(null)
      }, [selected])

      const beginDelete = useCallback(() => {
        setEditing(null)
        setConfirmDelete(true)
        setFormError(null)
        setActionError(null)
      }, [])

      const cancelEdit = useCallback(() => {
        if (busyAction === 'create' || busyAction === 'rename') return
        setEditing(null)
        setFormError(null)
      }, [busyAction])

      const submitEdit = useCallback(async (event) => {
        event.preventDefault()
        if (editing === null || busyAction !== null) return
        const value = editing.value.trim()
        if (value === '') {
          setFormError({ code: 'form-empty' })
          return
        }
        if (value.length > 80) {
          setFormError({ code: 'form-long' })
          return
        }
        setFormError(null)
        setActionError(null)
        setBusyAction(editing.mode)
        try {
          if (editing.mode === 'create') {
            const data = await request('create', {
              title: value,
              parentId: editing.parentId ?? undefined,
              // Top-level books follow the active UI language; subcategories
              // inherit the parent's stored language unless told otherwise.
              locale: editing.parentId === null && typeof getLocaleId === 'function' ? getLocaleId() : undefined,
            })
            if (!alive.current) return
            setEditing(null)
            await refresh(data.category.id)
          } else {
            const data = await request('rename', { categoryId: editing.categoryId, title: value })
            if (!alive.current) return
            setEditing(null)
            await refresh(data.category.id)
          }
        } catch (error) {
          if (!alive.current) return
          setFormError(error)
        } finally {
          if (alive.current) setBusyAction(null)
        }
      }, [busyAction, editing, getLocaleId, refresh])

      const deleteSelected = useCallback(async () => {
        if (selected === undefined || busyAction !== null || integrating) return
        setActionError(null)
        setBusyAction('delete')
        try {
          await request('delete', { categoryId: selected.id })
          if (!alive.current) return
          setConfirmDelete(false)
          setSelectedId(null)
          await refresh(null)
        } catch (error) {
          if (!alive.current) return
          setActionError(error)
        } finally {
          if (alive.current) setBusyAction(null)
        }
      }, [busyAction, integrating, refresh, selected])

      const startIntegration = useCallback(() => {
        if (selected === undefined || selectedId === null || integrating || busyAction !== null || editing !== null) return
        setActionError(null)
        onStartIntegration(selectedId, selected.pathTitle)
      }, [busyAction, editing, integrating, onStartIntegration, selected, selectedId])

      const editParent = editing !== null && editing.mode === 'create' && editing.parentId !== null
        ? byId.get(editing.parentId)
        : undefined
      const editTitle = editing === null
        ? ''
        : editing.mode === 'create'
          ? (editParent === undefined ? t('form.newRoot') : `${t('form.newChild')} · ${editParent.title}`)
          : `${t('form.rename')} · ${selected === undefined ? '' : selected.title}`
      const countText = flat.length === 1
        ? `1 ${t('dialog.countOne')}`
        : `${flat.length} ${t('dialog.countSuffix')}`

      let body
      if (success !== null) {
        const bookUrl = `/knowledge-library/book/${encodeURIComponent(success.categoryId)}?v=${success.version}`
        body = h('div', { className: 'km-success' },
          h('div', { className: 'km-success-icon' }, h(CheckIcon)),
          h('h3', {
            ref: successHeadingRef,
            tabIndex: -1,
            className: 'km-success-title',
          }, t('success.title')),
          h('dl', { className: 'km-success-meta' },
            h('div', { className: 'km-meta-row' },
              h('dt', null, t('success.category')),
              h('dd', null, success.pathTitle)),
            h('div', { className: 'km-meta-row' },
              h('dt', null, t('success.version')),
              h('dd', null, `v${success.version}`)),
            h('div', { className: 'km-meta-row' },
              h('dt', null, t('success.file')),
              h('dd', null, h('code', null, success.absolutePath)))),
          h('div', { className: 'km-success-actions' },
            h('a', {
              className: 'km-btn km-btn--primary',
              href: bookUrl,
              target: '_blank',
              rel: 'noopener noreferrer',
            }, t('success.open')),
            h('button', {
              type: 'button',
              className: 'km-btn km-btn--ghost',
              onClick: closeDialog,
            }, t('success.done'))))
      } else {
        const treeContent = loading
          ? h('div', { className: 'km-loading' }, h(Spinner), t('dialog.loading'))
          : loadError !== null
            ? h('div', { className: 'km-empty' },
              h('div', { className: 'km-error', role: 'alert' }, `${t('dialog.loadFailed')} ${errorText(t, loadError)}`),
              h('button', {
                type: 'button',
                className: 'km-btn km-btn--outline km-btn--sm',
                style: { marginTop: '10px' },
                onClick: () => { void refresh() },
              }, t('dialog.retry')))
            : flat.length === 0
              ? h('div', { className: 'km-empty' }, t('dialog.empty'))
              : h('div', { className: 'km-tree', role: 'group', 'aria-label': t('tree.aria') },
                flat.map(node => h('button', {
                  key: node.id,
                  type: 'button',
                  className: 'km-row-select',
                  style: { paddingLeft: `${10 + node.depth * 20}px` },
                  'aria-label': node.pathTitle,
                  'aria-pressed': node.id === selectedId,
                  disabled: busy || editing !== null,
                  onClick: () => { selectCategory(node.id) },
                },
                h('span', { className: 'km-row-icon' }, h(BookIcon, { size: 16 })),
                h('span', { className: 'km-row-title' }, node.title),
                h('span', { className: 'km-row-meta' }, `v${node.currentVersion}`))))

        const editor = editing === null
          ? null
          : h('form', { className: 'km-form', onSubmit: submitEdit },
            h('div', { className: 'km-form-title' }, editTitle),
            h('label', { className: 'km-field' },
              h('span', { className: 'km-field-label' }, t('form.name')),
              h('input', {
                className: 'km-input',
                type: 'text',
                value: editing.value,
                maxLength: 80,
                placeholder: t('form.namePlaceholder'),
                autoFocus: true,
                disabled: busyAction !== null,
                onChange: (event) => {
                  const value = event.target.value
                  setEditing(previous => previous === null ? previous : { ...previous, value })
                },
              })),
            formError === null
              ? null
              : h('div', { className: 'km-error', role: 'alert' }, errorText(t, formError)),
            h('div', { className: 'km-form-actions' },
              h('button', {
                type: 'submit',
                className: 'km-btn km-btn--primary km-btn--sm',
                disabled: busyAction !== null || editing.value.trim() === '',
              }, busyAction === 'create' || busyAction === 'rename' ? t('common.saving') : (editing.mode === 'create' ? t('common.create') : t('common.save'))),
              h('button', {
                type: 'button',
                className: 'km-btn km-btn--ghost km-btn--sm',
                disabled: busyAction !== null,
                onClick: cancelEdit,
              }, t('common.cancel'))))

        const selectionArea = selected === undefined
          ? null
          : confirmDelete
            ? h('div', { className: 'km-selection km-selection--stacked' },
              h('div', { className: 'km-confirm-title' }, `${t('delete.title')} · ${selected.pathTitle}`),
              h('p', { className: 'km-confirm-body' }, t('delete.warning')),
              h('div', { className: 'km-selection-actions' },
                h('button', {
                  type: 'button',
                  className: 'km-btn km-btn--danger km-btn--sm',
                  disabled: busyAction !== null || integrating,
                  onClick: () => { void deleteSelected() },
                }, busyAction === 'delete' ? t('common.saving') : t('delete.confirm')),
                h('button', {
                  type: 'button',
                  className: 'km-btn km-btn--outline km-btn--sm',
                  disabled: busyAction !== null,
                  onClick: () => {
                    setConfirmDelete(false)
                    setActionError(null)
                  },
                }, t('delete.back'))))
            : editing === null
              ? h('div', { className: 'km-selection' },
                h('div', { className: 'km-selection-info' },
                  h('span', { className: 'km-selection-label' }, t('selection.label')),
                  h('span', { className: 'km-selection-path', title: selected.pathTitle }, selected.pathTitle),
                  h('a', {
                    className: 'km-book-link',
                    href: `/knowledge-library/book/${encodeURIComponent(selected.id)}`,
                    target: '_blank',
                    rel: 'noopener noreferrer',
                  }, t('selection.openBook'))),
                h('div', { className: 'km-selection-actions' },
                  h('button', {
                    type: 'button',
                    className: 'km-btn km-btn--outline km-btn--sm',
                    disabled: busy,
                    onClick: () => { beginCreate(selected.id) },
                  }, t('selection.addChild')),
                  h('button', {
                    type: 'button',
                    className: 'km-btn km-btn--outline km-btn--sm',
                    disabled: busy,
                    onClick: beginRename,
                  }, t('selection.rename')),
                  h('button', {
                    type: 'button',
                    className: 'km-btn km-btn--danger km-btn--sm',
                    disabled: busy,
                    onClick: beginDelete,
                  }, t('selection.delete'))))
              : null

        body = h('div', { className: 'km-body' },
          h('div', { className: 'km-toolbar' },
            h('span', { className: 'km-toolbar-note' }, countText),
            h('button', {
              type: 'button',
              className: 'km-btn km-btn--outline km-btn--sm',
              disabled: busy || editing !== null || loading,
              onClick: () => { beginCreate(null) },
            }, t('dialog.newTop'))),
          editor,
          treeContent,
          selectionArea,
          actionError === null
            ? null
            : h('div', { className: 'km-error', role: 'alert' }, errorText(t, actionError)),
          integrationError === null
            ? null
            : h('div', { className: 'km-error', role: 'alert' }, errorText(t, integrationError)),
          integrating
            ? h('div', { className: 'km-progress', role: 'status' },
              h(Spinner),
              h('div', null,
                h('div', { className: 'km-progress-title' }, t('progress.title')),
                h('div', { className: 'km-progress-body' }, t('progress.body')),
                h('div', { className: 'km-progress-hint' }, t('progress.hint'))))
            : null)

        body = h(React.Fragment, null, body, h('div', { className: 'km-footer' },
          h('div', { className: 'km-footer-hint', title: selected === undefined ? undefined : selected.pathTitle },
            selected === undefined ? t('footer.noSelection') : `${t('selection.label')} · ${selected.pathTitle}`),
          h('div', { className: 'km-footer-actions' },
            h('button', {
              type: 'button',
              className: 'km-btn km-btn--ghost',
              onClick: closeDialog,
            }, t('common.close')),
            h('button', {
              type: 'button',
              className: 'km-btn km-btn--primary',
              disabled: selected === undefined || integrating || busyAction !== null || editing !== null || confirmDelete || loading,
              onClick: startIntegration,
            }, integrating ? h(React.Fragment, null, h(Spinner), t('footer.integrating')) : t('footer.integrate')))))
      }

      return h('dialog', {
        ref: dialogRef,
        className: 'km-dialog',
        'aria-labelledby': titleId,
        'aria-describedby': success === null ? subtitleId : undefined,
        'aria-busy': integrating ? 'true' : undefined,
        onCancel: (event) => {
          event.preventDefault()
          closeDialog()
        },
      },
      h('div', { className: 'km-panel' },
        h('div', { className: 'km-header' },
          h('div', { className: 'km-title-wrap' },
            h('h2', {
              ref: titleRef,
              id: titleId,
              tabIndex: -1,
              className: 'km-title',
            }, t('dialog.title')),
            success === null
              ? h('p', { id: subtitleId, className: 'km-subtitle' }, t('dialog.subtitle'))
              : null),
          h('button', {
            type: 'button',
            className: 'km-close',
            'aria-label': t('common.close'),
            title: t('common.close'),
            onClick: closeDialog,
          }, h(CloseIcon))),
        body))
    }

    function KnowledgeSaveAction(props) {
      const { messageId, sessionId, t, getLocaleId } = props
      const [open, setOpen] = useState(false)
      const [integration, setIntegration] = useState(null)
      const integrationRef = useRef(null)
      const alive = useRef(true)

      useEffect(() => {
        alive.current = true
        return () => { alive.current = false }
      }, [])

      const pending = integration?.status === 'pending'
      const startIntegration = useCallback((categoryId, pathTitle) => {
        if (integrationRef.current?.status === 'pending') return
        const started = { status: 'pending', categoryId, pathTitle }
        integrationRef.current = started
        setIntegration(started)
        request('integrate', { sessionId, messageId, categoryId }).then(
          (data) => {
            const completed = { status: 'success', categoryId, pathTitle, result: data.result }
            integrationRef.current = completed
            if (alive.current) setIntegration(completed)
          },
          (error) => {
            const failed = { status: 'error', categoryId, pathTitle, error }
            integrationRef.current = failed
            if (alive.current) setIntegration(failed)
          },
        )
      }, [messageId, sessionId])
      const closeDialog = useCallback(() => {
        if (integrationRef.current?.status !== 'pending') {
          integrationRef.current = null
          setIntegration(null)
        }
        setOpen(false)
      }, [])

      const label = pending ? t('action.pending') : t('action.save')
      return h(React.Fragment, null,
        h('button', {
          type: 'button',
          className: 'km-action',
          'aria-label': label,
          'aria-haspopup': 'dialog',
          title: label,
          'data-action-ongoing': pending ? 'true' : undefined,
          onClick: () => { setOpen(true) },
        },
        pending ? h(Spinner) : h(BookPlusIcon, { size: 15 }),
        h('span', { className: 'km-action-label' }, label)),
        open
          ? h(CategoryDialog, {
            t,
            getLocaleId,
            integration,
            onStartIntegration: startIntegration,
            onClose: closeDialog,
          })
          : null)
    }

    return {
      inject: ['slots', 'locale'],
      apply(ctx) {
        ctx.effect(() => ctx.locale.register(NS, { zh: ZH, en: EN }), 'knowledge-library: locale')
        const style = document.createElement('style')
        style.dataset.knowledgeLibrary = 'true'
        style.textContent = CSS
        document.head.appendChild(style)
        ctx.effect(() => () => style.remove(), 'knowledge-library: styles')
        const Action = props => h(KnowledgeSaveAction, {
          ...props,
          getLocaleId: () => ctx.locale.getLocale().active,
        })
        ctx.slots.inject('conversation.chat.assistant-actions', () => ctx.slots.register({
          name: 'conversation.chat.assistant-actions',
          id: 'knowledge-save',
          order: 20,
          locale: NS,
        }, Action))
      },
    }
  },
})
