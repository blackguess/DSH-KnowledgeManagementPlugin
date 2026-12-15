# 知识库 / Knowledge library

在 DeepSeek Harness 中把助手回复整理成可以持续更新的 HTML 书籍。插件在每条最终助手回复下方添加**存入知识库**按钮，并提供分类管理、HTML 版本管理和四个智能体工具。

## 安装

在会话中让智能体使用 `plugin_manager` 的 `install_bundle` 指向本目录，或在 **Plugins → Add plugin** 中选择本目录。补丁行 id 为 `knowledge-manager`（Plugins 页面中的条目 id 显示为 `include:knowledge-manager`），包名为 `@local/dsh-knowledge-manager`。

## 使用

1. 在任意一条已完成的助手回复下方点击**存入知识库**。
2. 在弹窗中创建知识分类和子分类，选择一个分类。
3. 点击**整合并生成 HTML**。当前会话的 agent 会再运行一个回合：读取该分类当前的 HTML、整理回复内容，并优先只提交一个新章节片段（由插件插入现有正文并保存为新版本）；如果书里有目录需要同步更新，或需要整体调整结构，则提交完整的新 HTML。两种方式都会生成新的版本文件。
4. 弹窗显示新版本号和文件位置，可以直接**打开 HTML**。新版本保存成功后，旧版本仍保留在磁盘上。

分类弹窗使用宿主主题与中文 / English 界面，支持新建顶层分类、在选中分类下新建子分类、重命名、删除（同时删除所有子分类及其 HTML 文件）；选中分类后还可以点击**打开当前 HTML**直接查看现有书籍。新建顶层分类时，书籍语言跟随当前界面语言（中文或 English）；新建子分类时继承父分类的书籍语言。agent 的整理指令和初始占位内容也使用书籍语言。

整合期间可以关闭弹窗，agent 仍会在对话里完成工作；重新打开弹窗会显示当前进度或结果，同一个回复在整合完成前不能再次提交。agent 的自动指令作为一次自动执行请求出现在对话中（可展开查看内容），不会伪装成用户消息。

## 数据位置

默认目录：`$DSH_HOME/knowledge-library`（未设置 `DSH_HOME` 时为 `~/.dsh/knowledge-library`）。

```text
knowledge-library/
  library.json                  # 分类树、当前版本和版本历史
  books/
    <categoryId>/
      v1.html
      v2.html
      ...
```

可以在 profile 的 `cordis.patch.yml` 中为 `knowledge-manager` 行设置 `config.dataDir`，或设置环境变量 `DSH_KNOWLEDGE_DIR` 来改写目录（目前没有设置表单）。卸载插件不会删除这些文件。

## 智能体工具

| 工具 | 作用 |
|---|---|
| `knowledge_categories` | `list` / `create` / `rename` / `delete`；`create` 支持可选的 `language`（`zh-CN` / `en`）；与弹窗操作同一份分类数据 |
| `knowledge_book_read` | 读取一个分类的当前 HTML、版本和文件路径 |
| `knowledge_book_append` | 把新章节片段插入当前 HTML 正文并生成新版本；不重写已有内容 |
| `knowledge_book_save` | 用完整 HTML 文档生成一个新版本；拒绝缺少文档结构或包含脚本的输入 |

## 安全与行为约束

- 书籍以独立 HTML 文件保存，不执行 JavaScript。保存时会拒绝 `<script>`、`<iframe>`、`<object>`、`<embed>`、`<base>` 和 meta refresh，并强制写入一条禁止脚本的 CSP `<meta>`；浏览器读取路由同时发送同样的 CSP 响应头。内联样式以及远程或内嵌图片仍可显示（CSP 阻止脚本、外部样式表和表单提交）。
- 新版本必须是以 `<!DOCTYPE html>` 开头、包含 `<html>`、`<head>…</head>`、`<body>…</body>` 和 `</html>` 的完整文档。单次 HTML 最大 1,500,000 个字符。
- 每次整合都会触发一次额外的 agent 回合，并把选中的回复和分类当前 HTML 发送给模型，因此会消耗模型用量。所选回复会在会话日志中再出现一次（作为这次整合的上下文消息）。
- 同一个分类的整合请求会串行执行，避免两个请求互相覆盖版本；不同分类可以并行。同一会话中“同一回复 + 同一分类”的并发整合会合并为一个请求，完成后再发起才会生成新版本。
- 整合指令要求当前会话的 agent 直接调用知识库工具；当前版本只跟踪当前会话的写入。如果 agent 改用子代理或工作流代写，插件可能无法把该写入归属到本次请求并提示未保存。
- 分类和 HTML 通过本机文件持久化，不进行云同步或多用户协作。重命名只更新分类名称和路径；已经生成的 HTML 正文标题不会被自动改写，下次整合时会使用新名称。
- 分类 API、HTML 读取路由和工具数据只对当前 DSH 用户可见；HTTP 路由要求 owner 权限。
- 当前版本的 Chat 把知识库的自动指令显示为通用的“收到执行请求 / Execution requested”回合触发提示，而不是知识库专属标题；展开后可查看整合指令。

## 开发测试

```text
node --test test/knowledge.test.mjs
```
