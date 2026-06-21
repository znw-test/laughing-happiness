---
name: html-markdown-designer
description: HTML-Markdown 原型设计插件的 Skill 文档。以纯 HTML 作为页面展示层，简单 JS 实现核心交互，Markdown 作为辅助说明文档，通过 data-readme 属性关联组件与其说明文档。引导 Pi Agent 使用插件的 MCP 工具进行可视化原型设计、选中节点查看文档、对话式修改 HTML 和 Markdown。
---

# HTML-Markdown 原型设计规范

核心理念：**HTML 负责展示，JS 让行为可见，Markdown 补充 JS 无法表达的"为什么"，data-readme 属性连接两者**。

## 核心原则

1. **HTML 是唯一的展示层**：页面结构、布局、样式全部由纯 HTML + CSS 实现，不依赖任何 UI 框架或组件库
2. **简单 JS 让行为可见**：核心交互（切换、筛选、弹窗、校验等）用简短的内联 JS 实现，使原型可运行、行为可验证
3. **Markdown 补充 JS 无法表达的部分**：业务规则、权限控制、边界场景、设计意图等由 Markdown 说明文档承载
4. **data-readme 是桥梁**：通过 HTML 元素上的 `data-readme` 属性，将页面或组件与其 Markdown 说明文档关联

## data-readme 约定

### 页面级说明

每个 HTML 页面配套一个同名 Markdown 文件，在 `<html>` 根节点声明：

```html
<html data-readme="页面名.md">
```

命名约定：`页面名.md` 与 `页面名.html` 同名、同目录。

### 节点级说明

任意功能节点可关联独立的 Markdown 说明文件：

```html
<button data-readme="登录按钮说明.md">登录</button>
<input data-readme="搜索框说明.md" type="text" placeholder="搜索...">
```

多个节点可指向同一个 .md 文件，共享同一份说明。

### 目录结构

```
项目目录/
├── 登录页.html              ← 页面 HTML
├── 登录页.md                ← 页面级说明
├── 首页.html
├── 首页.md
├── 登录按钮说明.md           ← 节点级说明
└── 搜索框说明.md
```

## 节点体系

所有节点使用原生 HTML 标签 + CSS 样式，分为布局节点和功能节点。

### 布局节点

负责页面结构划分，不承载业务内容：

| 节点类型 | HTML 实现 |
|---------|----------|
| 容器 | `<div>` |
| 弹性盒子 | `<div style="display:flex">` |
| 网格 | `<div style="display:grid">` |
| 头部/主体/底部 | `<header>` / `<main>` / `<footer>` |
| 侧边栏 | `<aside>` |
| 导航区 | `<nav>` |
| 区块 | `<section>` |
| 行容器 | `<div style="display:flex; flex-direction:row">` |
| 列容器 | `<div style="display:flex; flex-direction:column">` |

### 功能节点

承载实际内容和交互：

| 节点类型 | HTML 实现 |
|---------|----------|
| 文本 | `<p>` / `<span>` / `<h1>`~`<h6>` |
| 按钮 | `<button>` |
| 输入框 | `<input type="text">` |
| 文本域 | `<textarea>` |
| 下拉选择 | `<select>` + `<option>` |
| 复选框/单选框 | `<input type="checkbox">` / `<input type="radio">` |
| 图片 | `<img>` |
| 链接 | `<a>` |
| 列表 | `<ul>` / `<ol>` + `<li>` |
| 表格 | `<table>` + `<tr>` + `<td>` |
| 分割线 | `<hr>` |
| 卡片 | `<div>` + 样式 |

### 节点通用属性

每个节点可配置：文本内容、样式（宽高/边距/背景/边框/圆角/字体等）、ID / Class。布局节点额外支持排列方向、对齐方式、间距；功能节点额外支持占位内容（placeholder、src 占位等）。

## 生成约束

### 编写 HTML 页面时

1. 纯 HTML + CSS，禁止引入外部 UI 框架（Ant Design、Element UI、Bootstrap 等）
2. `<html>` 标签上必须添加 `data-readme="页面名.md"`
3. 关键功能节点上添加 `data-readme="xxx.md"` 关联说明
4. 语义化使用标签：header / main / footer / nav / section / aside
5. 布局优先使用 flexbox 或 grid
6. 一个 HTML 文件 = 一个完整页面
7. 重复出现的样式提取为 class 写入 `<style>` 标签，避免大量内联 style 重复（详见"样式管理"章节）
8. 跨页面共享的全局区域（导航栏、侧边栏等）使用 `data-component` 标记（详见"全局组件标记"章节）
9. 核心交互用简短内联 JS 实现，JS 写在页面底部 `<script>` 标签中（详见"交互脚本"章节）

### 编写 Markdown 说明时

1. 页面级文档：描述页面整体功能、用户流程、页面间跳转关系
2. 节点级文档：补充 JS 无法表达的业务规则、权限控制、边界场景、设计意图
3. JS 已实现的交互行为无需在 Markdown 中重复描述，Markdown 聚焦"为什么"和"什么条件下"
4. 文档应独立可读，不依赖 HTML 也能理解
5. 多个节点可引用同一份说明

### HTML 模板

```html
<!DOCTYPE html>
<html lang="zh-CN" data-readme="示例页.md">
<head>
  <meta charset="UTF-8">
  <title>示例页</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: -apple-system, sans-serif; }
    .btn-primary { padding: 6px 16px; background: #1890ff; color: #fff; border: none; border-radius: 4px; cursor: pointer; }
    .card { border: 1px solid #ddd; border-radius: 8px; padding: 16px; }
    .card-hidden { display: none; }
  </style>
</head>
<body>
  <header data-component="global-nav" style="display:flex; align-items:center; padding:12px 24px; background:#f5f5f5;">
    <h2>产品名称</h2>
    <nav style="margin-left:auto; display:flex; gap:16px;">
      <a href="#">首页</a>
      <a href="#">关于</a>
    </nav>
  </header>

  <main style="padding:24px;">
    <input type="text" placeholder="搜索卡片..." oninput="filterCards(this)" style="margin-bottom:16px; padding:6px 12px; border:1px solid #ddd; border-radius:4px;">
    <section id="card-grid" style="display:grid; grid-template-columns:repeat(3,1fr); gap:16px;">
      <div class="card" data-name="用户管理">
        <h3>用户管理</h3>
        <p>管理用户账号和权限</p>
        <button data-readme="操作按钮说明.md" class="btn-primary" style="margin-top:8px;">操作</button>
      </div>
    </section>
  </main>

  <footer style="padding:12px 24px; text-align:center; color:#999;">
    <p>版权信息</p>
  </footer>

  <script>
  function filterCards(input) {
    const kw = input.value.toLowerCase();
    document.querySelectorAll('#card-grid .card').forEach(card => {
      card.classList.toggle('card-hidden', !card.dataset.name.toLowerCase().includes(kw));
    });
  }
  </script>
</body>
</html>
```

## 样式管理

同一样式在页面中重复出现 3 次及以上时，必须提取为 class 写入 `<style>` 标签，而非反复内联。这是为了减少文件体积和 token 消耗。

```html
<style>
  .btn-primary { padding: 6px 16px; background: #1890ff; color: #fff; border: none; border-radius: 4px; cursor: pointer; }
  .tag-status-running { padding: 2px 8px; background: #e6f7ff; color: #1890ff; border-radius: 4px; font-size: 12px; }
</style>

<!-- 使用时只需 class，无需重复内联 -->
<button class="btn-primary">新建任务</button>
<span class="tag-status-running">进行中</span>
```

提取原则：布局类样式（flex/grid 方向、对齐等一次性使用的）可保留内联；视觉类样式（按钮、标签、卡片等重复元素）必须提取为 class。

## 全局组件标记

跨页面共享的区域（顶部导航、侧边栏、底部栏等）使用 `data-component` 属性标记，让 AI 识别"这是全局共享组件，结构与其他页面一致，无需重复分析"。

```html
<header data-component="global-nav" style="...">
  <!-- 全局导航，所有页面结构相同 -->
</header>

<aside data-component="project-sidebar" style="...">
  <!-- 项目侧边栏，所有页面结构相同 -->
</aside>
```

AI 处理规则：当任务只涉及某个页面的局部内容时，遇到 `data-component` 标记的区域可直接跳过，无需重新理解其结构。仅当任务明确要求修改全局组件时才进入分析。

## 交互脚本

用简短的内联 JS 让核心交互"可执行、可见"。JS 统一写在页面底部 `<script>` 标签中，不引入外部 JS 库。

### 适合用 JS 实现的交互

函数体控制在 5-10 行以内，逻辑自包含、不依赖外部状态：

- 标签页切换、下拉菜单展开收起
- 输入框实时搜索过滤（列表/表格筛选）
- 表单必填项校验
- 弹窗/抽屉打开关闭
- 计数器增减、复选框全选
- 状态标签切换（class 映射）
- 表格列排序

### 不适合用 JS 的交互

以下场景交给 Markdown 说明文档描述，不在原型中实现：

- API 调用和数据持久化
- 复杂权限判断和多角色流程
- 多组件联动的状态管理
- 路由和页面跳转逻辑（用 `<a href>` 即可）

### 编写规范

```html
<!-- 事件通过 onclick/onchange/oninput 等属性绑定 -->
<select onchange="switchStatus(this)">
  <option>待处理</option>
  <option>进行中</option>
</select>

<!-- 函数写在页面底部 <script> 中，简短自包含 -->
<script>
function switchStatus(el) {
  const tag = el.previousElementSibling;
  const map = { '待处理': 'tag-pending', '进行中': 'tag-running' };
  tag.className = 'tag ' + (map[el.value] || '');
  tag.textContent = el.value;
}
</script>
```

原则：一个函数只做一件事；用 class 切换而非直接操作 style；函数名语义化（如 `toggleModal`、`filterTable`）。

## 硬性禁止

- 禁止使用任何第三方 UI 组件库或 JS 库（jQuery、Lodash 等）
- 禁止将 Markdown 内容嵌入 HTML 进行渲染
- 禁止在 JS 中发起网络请求或操作外部 API
- JS 函数体不超过 10 行，不做复杂状态管理
- data-readme 的值是相对路径，相对于 HTML 文件所在目录
