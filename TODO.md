# HTML-Markdown 原型设计插件 — 开发任务清单

基于《总体设计.md》按阶段拆解，每个任务标注交付物、依赖关系和验收标准。

---

## 第零阶段：项目脚手架与环境搭建

> 目标：完成项目骨架，确保 `npm install && npm run dev` 可正常启动一个空 MCP Server。

| # | 任务 | 交付物 | 验收标准 | 状态 |
|---|------|--------|----------|------|
| 0.1 | 初始化 `package.json`，声明 `name`、`version`、`bin`（MCP 入口）、`scripts`（dev / build / start） | `package.json` | `npm install` 无报错 | ✅ |
| 0.2 | 配置 TypeScript：`tsconfig.json`，目标 ES2020，模块 NodeNext，输出 `dist/` | `tsconfig.json` | `npx tsc --noEmit` 通过 | ✅ |
| 0.3 | 安装核心依赖：`@modelcontextprotocol/sdk`、`ws`、`@types/ws`、`open`、`chokidar`（dev） | `package.json` 依赖列表 | `node_modules/` 正常安装 | ✅ |
| 0.4 | 创建 `.mcp.json`，声明 MCP Server 名称、入口文件路径、stdio 传输方式 | `.mcp.json` | OpenClaw 能识别并加载该 MCP Server（可先返回空工具列表） | ✅ |
| 0.5 | 搭建 `server/index.ts` 最小骨架：初始化 MCP Server 实例，注册 stdio 传输，能响应 `initialize` 请求 | `server/index.ts` | `echo '{"jsonrpc":"2.0","method":"initialize",...}' | node dist/index.js` 返回正确响应 | ✅ |
| 0.6 | 创建完整目录结构空壳：`server/`、`webview/`、`skills/html-markdown-designer/`、`hooks/sync-on-edit/`、`hooks/chat-relay/` | 目录树 | 目录结构与总体设计 §5 一致 | ✅ |
| 0.7 | 将根目录 `SKILL.md` 迁移到 `skills/html-markdown-designer/SKILL.md`，更新 frontmatter | 文件迁移 | 原路径不再存在，新路径可被 OpenClaw 加载 | ✅ |
| 0.8 | 添加 ESLint 配置（推荐 `@typescript-eslint/recommended`）和 `.gitignore` | `eslint.config.js`、`.gitignore` | `npx eslint server/` 无配置报错 | ✅ |
| 0.9 | 初始化 Git 仓库，首次提交 | `.git/` | `git log` 显示初始提交包含全部骨架文件 | ✅ |

---

## 第一阶段：核心闭环（MVP）

> 目标：跑通"启动预览 → 选中节点 → 查看 Markdown 文档"的基本链路。

### 1A：Server 基础能力

| # | 任务 | 交付物 | 前置依赖 | 验收标准 | 状态 |
|---|------|--------|----------|----------|------|
| 1A.1 | 实现 `server/browser.ts`：封装跨平台打开系统浏览器函数，macOS 用 `open`，Windows 用 `start`，Linux 用 `xdg-open` | `server/browser.ts` | — | 调用后系统默认浏览器打开指定 URL | ✅ |
| 1A.2 | 实现 `server/file-manager.ts` 基础功能：`scanPages(dir)` 扫描目录下所有 `.html` 文件并提取 `<html data-readme>` 声明，返回 `PageInfo[]`（文件名、页面标题、readme 路径） | `server/file-manager.ts` | — | 扫描测试目录返回正确的页面列表 | ✅ |
| 1A.3 | 实现 `server/file-manager.ts` 读取功能：`readPageContent(dir, pageName)` 读取 HTML 全文和对应 `.md` 文件内容 | 同上 | 1A.2 | 读取返回 HTML + Markdown 内容，文件不存在时返回明确错误 | ✅ |
| 1A.4 | 实现 `server/file-manager.ts` 读取功能：`readNodeMarkdown(dir, readmePath)` 读取节点级 Markdown 文件 | 同上 | 1A.2 | 返回文件内容，路径校验（防目录穿越） | ✅ |
| 1A.5 | 在 `server/index.ts` 中启动 HTTP 静态文件服务器，仅服务 `.html`、`.md`、`.css`、`.svg`、`.png`、`.jpg`、`.gif` 文件，其他类型返回 403 | `server/index.ts` | 1A.2 | 请求 `.html` 返回 200，请求 `.env` 返回 403 | ✅ |
| 1A.6 | HTTP 服务端口管理：默认端口 9527，被占用时自动递增重试（最多 10 次），返回实际端口号 | `server/index.ts` | 1A.5 | 9527 被占用时自动使用 9528 | ✅ |
| 1A.7 | HTTP 服务仅监听 `127.0.0.1` | 同上 | 1A.5 | 外部 IP 无法访问 | ✅ |

### 1B：MCP 工具注册（第一批）

| # | 任务 | 交付物 | 前置依赖 | 验收标准 | 状态 |
|---|------|--------|----------|----------|------|
| 1B.1 | 实现 `server/tools.ts`，注册 `launch_webview(projectDir, port?)` 工具：启动 HTTP Server + 打开浏览器，返回 `{ url, port }` | `server/tools.ts` | 1A.5, 1A.1 | Pi Agent 调用后浏览器打开项目页面列表 | ✅ |
| 1B.2 | 注册 `list_pages(projectDir)` 工具：返回所有 HTML 页面及其关联的 Markdown 文件列表 | 同上 | 1A.2 | 返回结构化的 `PageInfo[]` | ✅ |
| 1B.3 | 注册 `get_page_content(projectDir, pageName)` 工具：返回 HTML 全文 + 页面级 Markdown | 同上 | 1A.3 | 返回内容完整，格式正确 | ✅ |
| 1B.4 | 注册 `get_selection()` 工具：返回当前 WebView 中用户选中的节点信息（通过 WebSocket 向前端查询） | 同上 | 1C.3 | 返回 CSS 选择器、标签名、data-readme 值等 | ✅ |
| 1B.5 | 注册 `get_node_markdown(projectDir, readmePath)` 工具：返回指定节点级 Markdown 内容 | 同上 | 1A.4 | 返回内容正确 | ✅ |

### 1C：WebSocket 通信基础

| # | 任务 | 交付物 | 前置依赖 | 验收标准 | 状态 |
|---|------|--------|----------|----------|------|
| 1C.1 | 实现 `server/ws-broker.ts`：基于 `ws` 库创建 WebSocket Server，挂载到 HTTP Server 上，支持连接/断开事件 | `server/ws-broker.ts` | 1A.5 | WebSocket 连接可建立和关闭 | ✅ |
| 1C.2 | 实现连接鉴权：Server 启动时生成随机 token（32 字节 hex），WebSocket 握手 URL 中携带 `?token=xxx`，不匹配则拒绝连接 | 同上 | 1C.1 | 无 token 或错误 token 的连接被拒绝 | ✅ |
| 1C.3 | 实现 `node:selected` 消息处理：前端发来选中节点信息后，Server 存储为 `currentSelection`，`get_selection` MCP 工具可读取 | 同上 | 1C.1, 1B.4 | 前端选中 → Server 存储 → MCP 工具返回一致 | ✅ |
| 1C.4 | 实现 `page:changed` 消息处理：前端切换页面时，Server 返回新页面的 HTML 内容和页面级 Markdown | 同上 | 1C.1, 1A.3 | 切换后前端收到完整页面数据 | ✅ |
| 1C.5 | 实现 sessionId 机制：每个 WebSocket 连接分配唯一 sessionId，支持多标签页独立状态 | 同上 | 1C.1 | 两个浏览器标签各自维护选中状态 | ✅ |

### 1D：WebView 前端 — 预览与选中

| # | 任务 | 交付物 | 前置依赖 | 验收标准 | 状态 |
|---|------|--------|----------|----------|------|
| 1D.1 | 搭建 `webview/index.html` 基础骨架：双栏布局（左 60% 右 40%），顶部页面切换下拉框，左侧 iframe 区域，右侧面板区域 | `webview/index.html` | — | 浏览器打开显示双栏布局 | ✅ |
| 1D.2 | 实现页面列表加载：连接 WebSocket 后请求页面列表，填充下拉框，切换时发送 `page:changed` | 同上 | 1C.4 | 下拉框显示项目所有 HTML 页面，切换后 iframe 加载对应页面 | ✅ |
| 1D.3 | 实现 iframe srcdoc 注入方案：Server 在返回 HTML 时，在 `</body>` 前拼接注入脚本（高亮、选中、postMessage 通信），前端通过 `iframe.srcdoc` 加载 | 同上 + 注入脚本 | 1D.2, 1A.5 | iframe 中页面正常渲染，注入脚本生效 | ✅ |
| 1D.4 | 实现注入脚本 — 悬停高亮：鼠标移入元素时显示半透明蓝色遮罩（`outline: 2px solid rgba(24,144,255,0.4)`），移出恢复 | 注入脚本（嵌入 index.html 或由 Server 动态拼接） | 1D.3 | 悬停任意元素出现蓝色高亮 | ✅ |
| 1D.5 | 实现注入脚本 — 点击选中：点击元素时设为选中状态（`outline: 2px solid #1890ff`），取消前一个选中，通过 `postMessage` 向外层发送 `{ type: 'node-selected', selector, tagName, dataReadme, outerHTML }` | 同上 | 1D.4 | 点击元素后出现蓝色实线边框 | ✅ |
| 1D.6 | 实现注入脚本 — CSS 选择器生成：从被点击元素生成唯一 CSS 选择器路径（优先 id > data-readme > nth-child 路径），约 50 行代码 | 同上 | 1D.5 | 生成的选择器可通过 `document.querySelector` 唯一定位到该元素 | ✅ |
| 1D.7 | 外层页面接收 `postMessage`，通过 WebSocket 发送 `node:selected` 消息到 Server | `webview/index.html` | 1D.5, 1C.3 | 点击 iframe 内元素 → Server 收到选中信息 | ✅ |
| 1D.8 | iframe 内链接拦截：`<a>` 标签点击时，若 href 指向项目内 `.html` 文件则触发页面切换，若为外部 URL 则阻止并显示提示"外部链接已在原型模式中禁用" | 注入脚本 | 1D.3 | 内部链接正常切换，外部链接被拦截 | ✅ |

### 1E：WebView 前端 — Markdown 面板

| # | 任务 | 交付物 | 前置依赖 | 验收标准 | 状态 |
|---|------|--------|----------|----------|------|
| 1E.1 | 将 `marked.min.js` 本地打包到 `webview/` 目录 | `webview/marked.min.js` | — | 文件存在，可被 `<script>` 引用 | ✅ |
| 1E.2 | 右栏 Markdown 面板：接收 `markdown:updated` 消息后，使用 marked.js 渲染 Markdown 为 HTML 展示 | `webview/index.html` | 1E.1, 1C.3 | 选中带 `data-readme` 的节点后面板显示渲染后的 Markdown | ✅ |
| 1E.3 | 祖先回退查找：选中节点无 `data-readme` 时，沿 DOM 向上查找最近的带 `data-readme` 的祖先节点；仍无则显示页面级 Markdown | 注入脚本 + 外层逻辑 | 1E.2, 1D.6 | 选中无 readme 的子元素 → 显示父级或页面级 Markdown | ✅ |
| 1E.4 | 共享提示：当多个节点引用同一 Markdown 文件时，面板顶部显示"此说明还被 N 个其他节点共享" | `webview/index.html` + Server 查询逻辑 | 1E.2 | 选中共享 readme 的节点时出现提示 | ✅ |
| 1E.5 | `data-component` 可视化：全局组件区域在 iframe 中用虚线橙色边框标识，在右栏 DOM 树（此时尚未实现，可先预留接口）中用链接图标标记 | 注入脚本 | 1D.3 | `data-component` 区域出现橙色虚线边框 | ✅ |

### 1F：MVP 集成测试

| # | 任务 | 交付物 | 前置依赖 | 验收标准 | 状态 |
|---|------|--------|----------|----------|------|
| 1F.1 | 准备测试项目：创建含 2-3 个 HTML 页面 + 对应 Markdown + 全局组件的示例项目目录 | `examples/sample-project/` | — | 目录包含完整的页面级和节点级 data-readme | ✅ |
| 1F.2 | 端到端测试 — 启动流程：通过 MCP 客户端调用 `launch_webview`，验证浏览器打开、页面列表正确 | 测试脚本或手动验证 | 1B.1, 1D.2 | 浏览器成功打开并显示页面列表 | |
| 1F.3 | 端到端测试 — 选中与查看：在 iframe 中点击带 `data-readme` 的节点，验证 Markdown 面板刷新 | 同上 | 1D.7, 1E.2 | 选中 → Markdown 面板显示对应文档 | |
| 1F.4 | 端到端测试 — 页面切换：切换下拉框，验证 iframe 加载新页面、DOM 结构更新 | 同上 | 1D.2 | 切换后新页面正常显示 | |
| 1F.5 | 端到端测试 — 祖先回退：选中无 `data-readme` 的节点，验证回退到祖先或页面级 Markdown | 同上 | 1E.3 | 面板正确显示回退后的 Markdown | |

---

## 第二阶段：对话式编辑

> 目标：跑通"用户聊天输入 → AI 修改 HTML/Markdown → 预览实时刷新"的完整闭环。

### 2A：聊天面板前端

| # | 任务 | 交付物 | 前置依赖 | 验收标准 |
|---|------|--------|----------|----------|
| 2A.1 | 右栏底部聊天面板 UI：消息列表区（可滚动）+ 底部输入框 + 发送按钮，基础 CSS 样式 | `webview/index.html` | 1D.1 | 面板显示正常，可输入文字 |
| 2A.2 | 发送消息：用户按回车或点击发送按钮，通过 WebSocket 发送 `chat:message { text, sessionId }` | 同上 | 2A.1, 1C.1 | 消息发出后出现在消息列表中（乐观更新） |
| 2A.3 | 接收回复：监听 `chat:reply` 消息，将 AI 回复追加到消息列表，支持自动滚动到底部 | 同上 | 2A.2 | AI 回复实时出现在消息列表中 |
| 2A.4 | 状态指示器：监听 `chat:status` 消息（`thinking` / `working` / `done`），显示"AI 正在思考..."、"AI 正在修改文件..."等状态文本 | 同上 | 2A.3 | 状态文本随阶段切换 |
| 2A.5 | 变更摘要标签：AI 回复中若包含变更摘要信息，在消息气泡下方以小标签形式展示"修改了 xxx.html、xxx.md" | 同上 | 2A.3 | 标签正确显示被修改的文件名 |

### 2B：聊天消息中继到 Agent

| # | 任务 | 交付物 | 前置依赖 | 验收标准 |
|---|------|--------|----------|----------|
| 2B.1 | Server 端聊天消息队列：收到前端 `chat:message` 后，将消息连同当前选中节点上下文打包，写入 `.design-plugin/chat-queue.json`（原子写入：先写 `.tmp` 再 rename） | `server/ws-broker.ts` | 1C.1 | 发送消息后队列文件中出现新条目 |
| 2B.2 | 上下文打包：打包信息包含 `{ userMessage, currentPage, selectedNode: { selector, html, dataReadme }, isInGlobalComponent }` | 同上 | 2B.1, 1C.3 | 队列条目包含完整上下文 |
| 2B.3 | 编写 `hooks/chat-relay/HOOK.md`：声明监听 `.design-plugin/chat-queue.json` 文件变化事件 | `hooks/chat-relay/HOOK.md` | 2B.1 | Hook 元数据格式正确 |
| 2B.4 | 编写 `hooks/chat-relay/handler.ts`：检测到队列新消息后，注入到 Pi Agent 当前会话，触发 Agent 循环处理 | `hooks/chat-relay/handler.ts` | 2B.3 | WebView 发消息 → Agent 收到并处理 |
| 2B.5 | 注册 `send_message_to_webview(message)` MCP 工具：Agent 回复后调用此工具，Server 通过 WebSocket 推送 `chat:reply` 到前端 | `server/tools.ts` | 2A.3 | Agent 调用后前端聊天面板显示消息 |

### 2C：HTML/Markdown 修改与实时刷新

| # | 任务 | 交付物 | 前置依赖 | 验收标准 |
|---|------|--------|----------|----------|
| 2C.1 | 注册 `update_html(projectDir, pageName, content)` MCP 工具：将 HTML 内容写入文件，写入后 Server 推送 `html:updated` 到所有连接的 WebView | `server/tools.ts` + `server/file-manager.ts` | 1C.1 | 调用后 WebView 收到更新通知 |
| 2C.2 | 注册 `update_markdown(projectDir, readmePath, content)` MCP 工具：将 Markdown 内容写入文件，写入后推送 `markdown:updated` | 同上 | 1C.1 | 调用后 WebView Markdown 面板刷新 |
| 2C.3 | 前端 `html:updated` 处理：收到通知后刷新 iframe（重新请求页面内容并更新 srcdoc），刷新后尝试通过保存的 CSS 选择器恢复之前选中的节点 | `webview/index.html` | 2C.1, 1D.5 | iframe 刷新后选中状态恢复 |
| 2C.4 | 前端 `markdown:updated` 处理：收到通知后使用新 Markdown 内容刷新面板（无需重新选中） | 同上 | 2C.2 | Markdown 面板即时更新 |
| 2C.5 | `selection:focus` 推送：Agent 修改特定节点时，Server 推送 `selection:focus { selector }` 到前端，前端自动选中并高亮该节点 | Server + 前端 | 2C.3 | 前端自动跳转到被修改的节点 |
| 2C.6 | Agent 修改后在聊天面板追加系统消息："AI 更新了 xxx"（通过 `send_message_to_webview` 或自动触发） | Server 逻辑 | 2C.1, 2A.3 | 前端聊天面板出现系统通知 |

### 2D：sync-on-edit 容错钩子

| # | 任务 | 交付物 | 前置依赖 | 验收标准 |
|---|------|--------|----------|----------|
| 2D.1 | 编写 `hooks/sync-on-edit/HOOK.md`：声明监听 `after_tool_call` 事件，过滤 write/edit 工具对 `.html`/`.md` 文件的修改 | `hooks/sync-on-edit/HOOK.md` | — | Hook 元数据格式正确 |
| 2D.2 | 编写 `hooks/sync-on-edit/handler.ts`：检测到文件修改后，比对文件路径与项目目录，若匹配则通知 Server 推送 `html:updated` 或 `markdown:updated` | `hooks/sync-on-edit/handler.ts` | 2D.1 | Agent 用内置 edit 修改 HTML → WebView 自动刷新 |
| 2D.3 | 尝试从修改内容中解析 CSS 选择器信息（如 `update_html` 调用中的选择器参数），提供 `selection:focus` 的精准定位 | 同上 | 2D.2, 2C.5 | 修改后前端高亮到被改的具体节点 |

### 2E：对话编辑集成测试

| # | 任务 | 交付物 | 前置依赖 | 验收标准 |
|---|------|--------|----------|----------|
| 2E.1 | 端到端测试 — 聊天修改：在聊天面板输入"把按钮改成红色"，验证 Agent 调用工具 → HTML 更新 → iframe 刷新 → Markdown 更新 | 手动验证或集成测试 | 2B.4, 2C.3, 2C.4 | 全链路跑通 |
| 2E.2 | 端到端测试 — 终端修改：在 Pi Agent 终端输入"把导航栏改成深色"，验证 WebView 自动刷新 + 聊天面板出现通知 | 同上 | 2D.2, 2C.6 | 终端修改 → WebView 同步 |
| 2E.3 | 端到端测试 — 选中状态恢复：修改 HTML 后验证之前选中的节点在刷新后仍然高亮 | 同上 | 2C.3 | 选中状态在刷新后恢复 |

---

## 第三阶段：插件集成与打磨

> 目标：补全所有 MCP 工具、编写完整 SKILL.md、添加安全策略和错误处理，达到可发布状态。

### 3A：补充 MCP 工具

| # | 任务 | 交付物 | 前置依赖 | 验收标准 |
|---|------|--------|----------|----------|
| 3A.1 | 实现 `create_page(projectDir, pageName, template?)` 工具：原子性创建 `.html`（含 `data-readme` 声明和基础骨架）+ 同名 `.md`，支持可选模板参数 | `server/tools.ts` + `server/file-manager.ts` | 1A.3 | 创建后目录出现两个新文件，HTML 结构完整 |
| 3A.2 | `create_page` 创建后推送 `page:list_changed` 消息，前端自动刷新页面列表 | 同上 | 3A.1, 1C.1 | 前端下拉框出现新页面 |
| 3A.3 | 实现 `validate_project(projectDir)` 工具：检查 `<html>` 的 `data-readme` 声明完整性、引用的 `.md` 文件是否存在、孤立 `.md` 文件、重复内联样式（≥3 次），返回问题清单和修复建议 | `server/tools.ts` | 1A.2 | 对测试项目返回正确的诊断结果 |
| 3A.4 | 实现 `list_global_components(projectDir)` 工具：扫描所有 HTML 文件中 `data-component` 属性的节点，返回 `{ name, pages[], sampleHtml }` | 同上 | 1A.2 | 返回全局组件在各页面的分布 |

### 3B：DOM 树面板

| # | 任务 | 交付物 | 前置依赖 | 验收标准 |
|---|------|--------|----------|----------|
| 3B.1 | 右栏顶部 DOM 树面板 UI：以缩进列表展示简化 DOM 结构，每个节点显示标签名 + id/class 摘要 | `webview/index.html` | 1D.1 | 面板显示树形结构 |
| 3B.2 | 布局节点 vs 功能节点视觉区分：布局节点（div/header/main/footer/nav/section/aside）灰色字体，功能节点（button/input/a/p/table 等）正常字体 | 同上 | 3B.1 | 两类节点颜色不同 |
| 3B.3 | `data-readme` 节点标记：带文档图标（📄 或 SVG 图标），hover 显示 readme 路径 | 同上 | 3B.1 | 带 readme 的节点有图标标识 |
| 3B.4 | `data-component` 节点标记：带链接图标（🔗 或 SVG），标注"全局组件"文字 | 同上 | 3B.1 | 全局组件节点有特殊标识 |
| 3B.5 | DOM 树 ↔ iframe 双向联动：点击树中节点 = 点击 iframe 中对应元素（触发选中），iframe 中选中节点后 DOM 树中对应项高亮并滚动到可视区 | 同上 | 1D.7 | 双向联动正常工作 |
| 3B.6 | DOM 树数据来源：iframe 加载页面后，注入脚本提取简化 DOM 结构通过 `postMessage` 发送给外层 | 注入脚本 | 3B.1, 1D.3 | DOM 树正确反映页面结构 |

### 3C：SKILL.md 编写

| # | 任务 | 交付物 | 前置依赖 | 验收标准 |
|---|------|--------|----------|----------|
| 3C.1 | 编写 Skill 触发条件：何时调用 `launch_webview`、何时调用 `get_selection` | `skills/html-markdown-designer/SKILL.md` | — | 描述清晰，Agent 可据此决策 |
| 3C.2 | 编写修改策略指南：优先用 `edit` 做局部修改（省 token），`update_html` 仅用于新建；修改后用 `send_message_to_webview` 说明变更 | 同上 | 3C.1 | 策略覆盖常见场景 |
| 3C.3 | 编写 `data-readme` 维护规则：增删 `data-readme` 时同步创建/删除 `.md` 文件，修改前检查共享引用 | 同上 | 3C.1 | 规则与 SKILL.md（原型规范）一致 |
| 3C.4 | 编写全局组件处理指南：修改前检查 `data-component`，告知影响范围，确认后遍历所有页面执行修改 | 同上 | 3A.4 | 指南覆盖跨页面修改场景 |
| 3C.5 | 编写原型约束摘录：纯 HTML+CSS 禁第三方库、语义化标签、flexbox/grid 优先、JS ≤10 行、禁网络请求 | 同上 | 3C.1 | 约束与原始 SKILL.md 一致 |

### 3D：错误处理与安全加固

| # | 任务 | 交付物 | 前置依赖 | 验收标准 |
|---|------|--------|----------|----------|
| 3D.1 | 前端 WebSocket 断线重连：指数退避策略（初始 1s，最大 30s），重连后通过 `connect` 消息携带 sessionId 恢复状态 | `webview/index.html` | 1C.5 | 断开 Server 后重启 → 前端自动重连并恢复状态 |
| 3D.2 | 聊天历史持久化：Server 内存中保存每个 sessionId 的最近聊天消息（最多 200 条），重连后前端通过 `get_chat_history` 请求恢复 | `server/ws-broker.ts` | 1C.5 | 重连后聊天历史恢复 |
| 3D.3 | 前端错误提示条：收到 `error` 消息后在页面底部显示可关闭的红色提示条，3 秒后自动消失或手动关闭 | `webview/index.html` | 1C.1 | 错误消息可视化展示 |
| 3D.4 | MCP 工具错误统一格式：文件不存在、权限不足、路径越界等错误返回结构化 `{ error: string, code: string }` | `server/tools.ts` | — | 错误信息清晰，前端可解析 |
| 3D.5 | 文件类型白名单强化：HTTP Server 严格校验请求路径的文件扩展名，拒绝 `.env`、`.json`（非 webview 目录下的）、`.ts` 等 | `server/index.ts` | 1A.5 | 非法文件类型请求返回 403 |
| 3D.6 | 路径穿越防护：所有文件读写操作校验路径必须在 `projectDir` 范围内（`path.resolve` + `startsWith` 检查） | `server/file-manager.ts` | 1A.2 | `../../etc/passwd` 类路径被拒绝 |

### 3E：版本历史

| # | 任务 | 交付物 | 前置依赖 | 验收标准 |
|---|------|--------|----------|----------|
| 3E.1 | Server 内存 diff 记录：每次 `update_html` 或 `update_markdown` 时，保存 `{ timestamp, file, before, after }` 到环形缓冲区（每个文件保留最近 20 条） | `server/ws-broker.ts` 或新建 `server/history.ts` | 2C.1, 2C.2 | 修改后历史记录正确保存 |
| 3E.2 | 注册 `get_history(pageName)` MCP 工具：返回指定页面的历史修改列表（时间、文件、变更摘要） | `server/tools.ts` | 3E.1 | 返回结构化的历史列表 |
| 3E.3 | 注册 `revert_change(pageName, versionId)` MCP 工具：将指定文件回退到历史版本，写入文件后推送更新到 WebView | 同上 | 3E.1, 2C.1 | 回退后 WebView 即时刷新 |
| 3E.4 | 聊天面板"撤销"按钮：每条 AI 修改回复旁显示"撤销"按钮，点击调用 `revert_change` | `webview/index.html` | 3E.3, 2A.3 | 点击撤销 → 页面回退 |

### 3F：第三阶段集成测试

| # | 任务 | 交付物 | 前置依赖 | 验收标准 |
|---|------|--------|----------|----------|
| 3F.1 | 端到端测试 — 创建新页面：通过 MCP 调用 `create_page`，验证文件创建 + 页面列表刷新 | 测试脚本 | 3A.2 | 新页面出现在下拉框 |
| 3F.2 | 端到端测试 — 项目验证：调用 `validate_project`，对故意包含问题的测试项目返回正确诊断 | 同上 | 3A.3 | 诊断结果覆盖所有检查项 |
| 3F.3 | 端到端测试 — 版本回退：修改 → 再次修改 → 撤销 → 验证回退到第一版 | 同上 | 3E.4 | 回退后内容与第一版一致 |
| 3F.4 | 安全测试：尝试通过 HTTP 访问 `.env` 文件，尝试通过 MCP 工具读取 `projectDir` 外的文件 | 同上 | 3D.5, 3D.6 | 所有非法访问被拒绝 |

---

## 第四阶段：跨平台与增强

> 目标：扩展兼容性、支持多用户协同、添加导出能力、优化性能。

### 4A：OpenCode 适配

| # | 任务 | 交付物 | 前置依赖 | 验收标准 |
|---|------|--------|----------|----------|
| 4A.1 | 添加 chokidar 文件监听：当检测到运行环境无 Hook 机制时，启用 chokidar 监听项目目录 `.html`/`.md` 文件变化，替代 `sync-on-edit` 钩子 | `server/file-manager.ts` | 1A.2 | 无 Hook 环境下文件修改仍能推送到 WebView |
| 4A.2 | 环境检测逻辑：Server 启动时探测是否在 OpenClaw 环境中（检查 `.mcp.json` 或环境变量），决定使用 Hook 还是 chokidar | `server/index.ts` | 4A.1 | 两种环境都能正常工作 |
| 4A.3 | 编写 OpenCode 接入文档：README 中说明如何在 OpenCode 配置文件中添加该 MCP Server | `README.md` | 4A.2 | 按文档操作后 OpenCode 可调用全部工具 |

### 4B：多标签支持强化

| # | 任务 | 交付物 | 前置依赖 | 验收标准 |
|---|------|--------|----------|----------|
| 4B.1 | sessionId 隔离完善：每个标签页独立维护选中状态、当前页面、聊天历史，互不干扰 | `server/ws-broker.ts` | 1C.5 | 两个标签操作互不影响 |
| 4B.2 | 广播策略：`html:updated`、`markdown:updated`、`page:list_changed` 广播给所有连接；`selection:focus`、`chat:reply` 只发给发起请求的 sessionId | 同上 | 4B.1 | 全局更新广播，个人状态隔离 |

### 4C：项目导出

| # | 任务 | 交付物 | 前置依赖 | 验收标准 |
|---|------|--------|----------|----------|
| 4C.1 | 实现 `export_project(projectDir, outputDir?)` MCP 工具：将项目目录中所有 `.html` 和 `.md` 文件打包为 ZIP | `server/tools.ts` | — | 生成的 ZIP 包含所有页面和文档 |
| 4C.2 | WebView 导出按钮：页面顶部添加"导出"按钮，点击后调用 `export_project`，触发浏览器下载 | `webview/index.html` | 4C.1 | 点击后浏览器下载 ZIP 文件 |

### 4D：selection:focus 精准定位

| # | 任务 | 交付物 | 前置依赖 | 验收标准 |
|---|------|--------|----------|----------|
| 4D.1 | iframe 刷新后精准定位：使用保存的 CSS 选择器在刷新后的 DOM 中重新定位元素，若元素仍存在则恢复选中并滚动到可视区域，若不存在则清除选中状态 | 注入脚本 + 外层逻辑 | 2C.3 | 修改后自动滚动到被改节点位置 |
| 4D.2 | Agent 端选择器传递：`update_html` 工具支持可选的 `targetSelector` 参数，Agent 修改特定节点时传入，Server 通过 `selection:focus` 推送 | `server/tools.ts` | 4D.1, 2C.5 | Agent 指定选择器 → 前端精准高亮 |

### 4E：性能优化

| # | 任务 | 交付物 | 前置依赖 | 验收标准 |
|---|------|--------|----------|----------|
| 4E.1 | 大文件处理：HTML 超过 500KB 时，DOM 树面板延迟渲染（虚拟滚动或折叠深层节点） | `webview/index.html` | 3B.1 | 大页面 DOM 树不卡顿 |
| 4E.2 | WebSocket 消息压缩：启用 `ws` 库的 perMessageDeflate 选项 | `server/ws-broker.ts` | 1C.1 | 大消息传输体积减小 |
| 4E.3 | iframe 刷新优化：对于局部修改（Agent 提供了 targetSelector），尝试只替换 iframe 中对应节点的 outerHTML 而非整页刷新 | 注入脚本 | 4D.2 | 局部修改后页面无闪烁 |
| 4E.4 | Markdown 渲染缓存：同一 readmePath 未修改时复用上次渲染结果 | `webview/index.html` | 1E.2 | 重复选中同一节点时 Markdown 面板无重绘延迟 |

### 4F：第四阶段测试与发布

| # | 任务 | 交付物 | 前置依赖 | 验收标准 |
|---|------|--------|----------|----------|
| 4F.1 | 多标签协同测试：两个标签同时操作同一项目，验证广播和隔离策略 | 测试脚本 | 4B.2 | 行为符合预期 |
| 4F.2 | 导出功能测试：导出 → 解压 → 验证文件完整性 | 同上 | 4C.2 | ZIP 内容完整 |
| 4F.3 | 性能基准测试：1MB HTML 页面的 DOM 树加载时间 < 2s，iframe 刷新时间 < 500ms | 测试报告 | 4E.1, 4E.3 | 满足性能指标 |
| 4F.4 | 编写 README.md：项目介绍、安装方法、使用指南、MCP 工具列表、配置示例 | `README.md` | 全部 | 文档完整覆盖功能 |
| 4F.5 | 发布准备：`npm publish` 配置（`files` 字段、`prepublishOnly` 构建脚本）、版本号设定 | `package.json` 更新 | 全部 | `npm pack` 产物包含所有必要文件 |

---

## 附录：任务依赖关系图

```
阶段 0（脚手架）
  └→ 阶段 1A（Server 基础）─→ 1B（MCP 工具第一批）
                          └→ 1C（WebSocket 基础）─→ 1D（前端预览与选中）
                                                └→ 1E（Markdown 面板）
                                                  └→ 1F（MVP 集成测试）

阶段 1 ─→ 阶段 2A（聊天前端）─→ 2B（消息中继）
                              └→ 2C（修改与刷新）─→ 2D（sync-on-edit 钩子）
                                                  └→ 2E（对话编辑测试）

阶段 2 ─→ 阶段 3A（补充工具）─→ 3B（DOM 树面板）
                              └→ 3C（SKILL.md）
                              └→ 3D（错误与安全）
                              └→ 3E（版本历史）─→ 3F（集成测试）

阶段 3 ─→ 阶段 4A~4E（增强功能）─→ 4F（发布）
```
