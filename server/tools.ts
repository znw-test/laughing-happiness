import { z } from 'zod';
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { startHttpServer, serverState, wsBroker } from './http-server.js';
import { openBrowser } from './browser.js';

export function registerTools(server: McpServer): void {

  // ── launch_webview ───────────────────────────────────────

  server.tool(
    'launch_webview',
    '启动本地 HTTP 服务器并打开系统浏览器，加载项目目录中的 HTML 原型页面。',
    {
      projectDir: z.string().describe('项目目录的绝对路径'),
      port: z.number().optional().default(9527).describe('HTTP 服务端口，默认 9527'),
    },
    async ({ projectDir, port }) => {
      try {
        // Validate projectDir
        const fs = await import('node:fs/promises');
        const stat = await fs.stat(projectDir);
        if (!stat.isDirectory()) {
          return {
            content: [{ type: 'text', text: JSON.stringify({ error: 'projectDir 必须是一个目录', code: 'INVALID_DIR' }) }],
          };
        }

        const state = await startHttpServer(projectDir, port);
        const urlWithToken = `${state.url}?token=${state.token}`;

        // Open browser (non-blocking)
        openBrowser(urlWithToken).catch(() => {
          // Browser open failure is non-fatal
        });

        return {
          content: [{
            type: 'text',
            text: JSON.stringify({
              url: state.url,
              port: state.port,
              token: state.token,
              message: `WebView 已启动: ${state.url}`,
            }),
          }],
        };
      } catch (err: any) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ error: err.message, code: 'LAUNCH_FAILED' }) }],
        };
      }
    },
  );

  // ── list_pages ───────────────────────────────────────────

  server.tool(
    'list_pages',
    '扫描项目目录，返回所有 HTML 页面及其关联的 Markdown 文件信息。',
    {
      projectDir: z.string().describe('项目目录的绝对路径'),
    },
    async ({ projectDir }) => {
      try {
        const { FileManager } = await import('./file-manager.js');
        const fm = new FileManager(projectDir);
        const pages = await fm.scanPages();
        return {
          content: [{ type: 'text', text: JSON.stringify({ pages }) }],
        };
      } catch (err: any) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ error: err.message, code: 'SCAN_FAILED' }) }],
        };
      }
    },
  );

  // ── get_page_content ─────────────────────────────────────

  server.tool(
    'get_page_content',
    '读取指定 HTML 文件的完整内容及其页面级 Markdown 文档。',
    {
      projectDir: z.string().describe('项目目录的绝对路径'),
      pageName: z.string().describe('页面文件名（不含 .html 后缀）'),
    },
    async ({ projectDir, pageName }) => {
      try {
        const { FileManager } = await import('./file-manager.js');
        const fm = new FileManager(projectDir);
        const content = await fm.readPageContent(pageName);
        return {
          content: [{ type: 'text', text: JSON.stringify(content) }],
        };
      } catch (err: any) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ error: err.message, code: 'READ_FAILED' }) }],
        };
      }
    },
  );

  // ── get_selection ────────────────────────────────────────

  server.tool(
    'get_selection',
    '获取 WebView 中当前选中节点的完整信息。若无选中节点返回 null。',
    {},
    async () => {
      try {
        if (!wsBroker) {
          return {
            content: [{ type: 'text', text: JSON.stringify({ selected: null, error: 'WebView 尚未启动' }) }],
          };
        }

        const selection = wsBroker.getSelection();
        if (!selection) {
          return {
            content: [{ type: 'text', text: JSON.stringify({ selected: null }) }],
          };
        }

        // Try to read the associated Markdown
        let markdownContent: string | null = null;
        let resolvedReadmePath: string | null = null;
        if (selection.dataReadme && serverState.projectDir) {
          try {
            const { FileManager } = await import('./file-manager.js');
            const fm = new FileManager(serverState.projectDir);
            markdownContent = await fm.readNodeMarkdown(selection.dataReadme);
            resolvedReadmePath = selection.dataReadme;
          } catch {
            // Markdown file doesn't exist
          }
        }

        return {
          content: [{
            type: 'text',
            text: JSON.stringify({ selected: selection, markdownContent, resolvedReadmePath }),
          }],
        };
      } catch (err: any) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ error: err.message, code: 'SELECTION_FAILED' }) }],
        };
      }
    },
  );

  // ── get_node_markdown ────────────────────────────────────

  server.tool(
    'get_node_markdown',
    '读取指定节点级 Markdown 说明文件的内容。',
    {
      projectDir: z.string().describe('项目目录的绝对路径'),
      readmePath: z.string().describe('Markdown 文件的相对路径（相对于 projectDir）'),
    },
    async ({ projectDir, readmePath }) => {
      try {
        const { FileManager } = await import('./file-manager.js');
        const fm = new FileManager(projectDir);
        const content = await fm.readNodeMarkdown(readmePath);
        const referenceCount = await fm.getReadmeReferenceCount(readmePath);
        return {
          content: [{ type: 'text', text: JSON.stringify({ content, referenceCount }) }],
        };
      } catch (err: any) {
        return {
          content: [{ type: 'text', text: JSON.stringify({ error: err.message, code: 'READ_FAILED' }) }],
        };
      }
    },
  );
}
