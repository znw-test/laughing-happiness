# HTML-Markdown 原型设计插件

可视化原型 IDE 插件，支持在浏览器中预览 HTML 原型页面、点选 DOM 节点查看关联的 Markdown 说明文档，并通过对话式交互修改 HTML 和 Markdown。

## 前置要求

- Node.js ≥ 18
- Pi Agent（OpenClaw 生态）已安装并可用

## 安装与构建

```bash
# 进入项目目录
cd D:\Code\NewIdea\DesignPlugin

# 安装依赖
npm install

# 编译 TypeScript
npm run build
```

编译产物在 `dist/` 目录下。

## 配置 Pi Agent 加载 MCP Server

Pi Agent 通过 `.mcp.json` 文件发现 MCP Server。你需要让 Pi Agent 知道这个配置文件的位置。

**方式一：在项目目录下启动 Pi Agent**

直接在插件项目根目录打开 Pi Agent 终端，Pi Agent 会自动读取当前目录的 `.mcp.json`：

```bash
cd D:\Code\NewIdea\DesignPlugin
# 在此目录启动 Pi Agent
```

**方式二：在 Pi Agent 设置中手动添加**

打开 Pi Agent 的 MCP 设置，添加一个新的 MCP Server：

```json
{
  "mcpServers": {
    "html-markdown-designer": {
      "command": "node",
      "args": ["D:/Code/NewIdea/DesignPlugin/dist/index.js"],
      "transport": "stdio"
    }
  }
}
```

> 注意：Windows 路径使用正斜杠 `/` 或双反斜杠 `\\`。

**验证 MCP Server 已加载**

在 Pi Agent 终端中输入以下指令，确认 Agent 能识别工具：

```
你有哪些 MCP 工具？
```

Agent 应回复包含 `launch_webview`、`list_pages` 等工具名称。

## 端到端测试

以下测试使用 `examples/sample-project/` 目录中的示例项目。该目录包含：

```
examples/sample-project/
├── 首页.html              ← 首页（含 global-nav 全局组件、3 个功能卡片）
├── 首页.md                ← 首页说明
├── 用户管理.html           ← 用户管理页（含 global-nav、用户表格）
├── 用户管理.md             ← 用户管理说明
└── 操作按钮说明.md          ← 节点级说明（被多个按钮共享）
```

---

### 测试 1：启动预览（1F.2）

**目标**：验证 `launch_webview` 工具能启动 HTTP Server 并打开浏览器。

**步骤**：

1. 在 Pi Agent 终端中输入：
   ```
   打开原型预览，项目目录是 D:\Code\NewIdea\DesignPlugin\examples\sample-project
   ```

2. **预期结果**：
   - Agent 调用 `launch_webview` 工具
   - 终端返回类似：`WebView 已启动: http://127.0.0.1:9527`
   - 系统默认浏览器自动打开该 URL
   - 浏览器页面显示双栏布局，左侧是页面预览，右侧是面板区域
   - 顶部下拉框中出现"首页"和"用户管理"两个页面选项
   - iframe 中加载了首页内容（标题、功能卡片、导航栏）

3. **检查点**：
   - [ ] 浏览器成功打开
   - [ ] 页面列表下拉框显示 2 个页面
   - [ ] iframe 中正确渲染了首页 HTML
   - [ ] 导航栏区域有橙色虚线边框（`data-component` 全局组件标记）
   - [ ] 右上角显示"已连接"状态

---

### 测试 2：选中节点与 Markdown 查看（1F.3）

**目标**：验证点击 iframe 中的元素能触发选中高亮，并在右栏显示关联的 Markdown 文档。

**步骤**：

1. 在浏览器中，点击 iframe 里首页的任意一个功能卡片上的"了解更多"按钮（该按钮有 `data-readme="操作按钮说明.md"`）

2. **预期结果**：
   - 被点击的按钮出现蓝色实线边框（`outline: 2px solid #1890ff`）
   - 右侧 DOM 树面板中对应节点高亮
   - 右侧 Markdown 面板显示"操作按钮说明.md"的渲染内容
   - Markdown 面板顶部出现黄色提示条："此说明还被 3 个其他节点共享"（因为用户管理页也有引用该文件的按钮）

3. **进一步验证**：
   - 在 Pi Agent 终端中输入：
     ```
     当前选中的是什么节点？
     ```
   - Agent 应调用 `get_selection` 工具并返回选中节点的信息（标签名、CSS 选择器、data-readme 值等）

4. **检查点**：
   - [ ] 点击元素出现蓝色选中边框
   - [ ] 悬停其他元素出现蓝色半透明高亮
   - [ ] Markdown 面板显示渲染后的文档内容
   - [ ] 共享引用时出现"还被 N 个节点共享"提示
   - [ ] `get_selection` MCP 工具返回正确的节点信息

---

### 测试 3：页面切换（1F.4）

**目标**：验证切换页面后 iframe 加载新页面，DOM 树面板更新。

**步骤**：

1. 在浏览器顶部下拉框中选择"用户管理"

2. **预期结果**：
   - iframe 加载用户管理页面（表格布局、用户数据行、操作按钮）
   - DOM 树面板自动更新为用户管理页的 DOM 结构
   - 导航栏依然显示橙色虚线边框（全局组件 `data-component="global-nav"`）

3. **反向测试**：在 iframe 中点击用户管理页内部指向"首页.html"的链接

4. **预期结果**：
   - 自动切换回首页（内部链接拦截生效）
   - 不会跳转到外部 URL

5. **外部链接测试**：如果页面中有外部链接（`https://...`），点击它

6. **预期结果**：
   - 页面底部出现红色提示条："外部链接已在原型模式中禁用"
   - 3 秒后自动消失

7. **检查点**：
   - [ ] 下拉框切换后 iframe 加载新页面
   - [ ] DOM 树面板内容更新
   - [ ] 内部 HTML 链接触发页面切换
   - [ ] 外部链接被拦截并显示提示

---

### 测试 4：祖先回退（1F.5）

**目标**：验证选中没有 `data-readme` 属性的子元素时，系统能向上查找最近的带 `data-readme` 的祖先节点。

**步骤**：

1. 在首页 iframe 中，点击功能卡片的标题文字（`<h3>` 标签，它本身没有 `data-readme`）

2. **预期结果**：
   - `<h3>` 被选中（蓝色边框）
   - 注入脚本的 `findDataReadme()` 沿 DOM 向上查找
   - 最终回退到 `<html data-readme="首页.md">`
   - Markdown 面板显示"首页.md"的内容（页面级说明文档）

3. **对比验证**：点击同一个卡片上带 `data-readme="操作按钮说明.md"` 的按钮

4. **预期结果**：
   - Markdown 面板切换为"操作按钮说明.md"的内容（节点级文档）

5. **检查点**：
   - [ ] 选中无 `data-readme` 的元素 → 面板显示页面级 Markdown
   - [ ] 选中带 `data-readme` 的元素 → 面板显示节点级 Markdown
   - [ ] 切换过程流畅，无需手动操作

---

### 测试 5：WebSocket 断线重连（可选）

**目标**：验证 WebSocket 断线后自动重连。

**步骤**：

1. 在浏览器中正常使用插件（确认连接状态为"已连接"）
2. 在终端中按 `Ctrl+C` 终止 MCP Server 进程
3. 观察浏览器顶部状态 → 应变为"已断开，重连中..."
4. 重新启动 MCP Server（在 Pi Agent 中再次调用 `launch_webview`）
5. 浏览器应自动重连，状态恢复为"已连接"

**检查点**：
- [ ] 断线后显示重连状态
- [ ] Server 重启后自动恢复连接
- [ ] 重连后页面状态正常

---

## 项目结构

```
design-plugin/
├── package.json                  # 项目清单
├── tsconfig.json                 # TypeScript 配置
├── .mcp.json                     # MCP Server 声明
├── eslint.config.js              # ESLint 配置
│
├── server/
│   ├── index.ts                  # MCP Server 入口 + HTTP Server
│   ├── tools.ts                  # MCP 工具定义（5 个工具）
│   ├── file-manager.ts           # 文件读写管理
│   ├── ws-broker.ts              # WebSocket 消息分发
│   ├── browser.ts                # 系统浏览器启动
│   └── types.ts                  # 共享类型定义
│
├── webview/
│   ├── index.html                # WebView 主页面（单文件应用）
│   └── marked.min.js             # Markdown 渲染库
│
├── skills/
│   └── html-markdown-designer/
│       └── SKILL.md              # Skill 文档
│
├── hooks/
│   ├── sync-on-edit/             # 文件修改同步钩子
│   └── chat-relay/               # 聊天消息中继钩子
│
└── examples/
    └── sample-project/           # 测试项目
```

## 开发命令

```bash
npm run dev     # TypeScript watch 模式（开发用）
npm run build   # 编译 TypeScript
npm run start   # 启动 MCP Server（通常由 Pi Agent 调用）
```

## MCP 工具列表

| 工具 | 说明 |
|------|------|
| `launch_webview(projectDir, port?)` | 启动 HTTP Server + 打开浏览器 |
| `list_pages(projectDir)` | 扫描项目目录返回页面列表 |
| `get_page_content(projectDir, pageName)` | 读取 HTML 内容和页面级 Markdown |
| `get_selection()` | 获取当前 WebView 选中节点信息 |
| `get_node_markdown(projectDir, readmePath)` | 读取节点级 Markdown 内容 |
