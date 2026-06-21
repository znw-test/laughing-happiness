import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import http from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import WebSocket from 'ws';
import { registerTools } from '../../server/tools.js';
import { resetServerState } from '../../server/http-server.js';
import { createTempProject } from '../helpers/setup.js';
import { connectWs, waitForMessage, wsSend } from '../helpers/ws-client.js';

// launch_webview calls openBrowser() which would pop open a real browser
// window during the test. Mock it out so the test stays headless.
vi.mock('../../server/browser.js', () => ({
  openBrowser: vi.fn().mockResolvedValue(undefined),
}));

interface LaunchResult {
  url: string;
  port: number;
  token: string;
  message: string;
}

/** Parse the first text content block of a CallToolResult as JSON. */
function parseToolResult(result: any): any {
  expect(result.isError, `tool returned error: ${JSON.stringify(result.content)}`).toBeFalsy();
  expect(result.content).toBeDefined();
  expect(result.content[0].type).toBe('text');
  return JSON.parse(result.content[0].text);
}

function httpGet(url: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    http.get(url, (res) => {
      let body = '';
      res.on('data', (c) => (body += c));
      res.on('end', () => resolve({ status: res.statusCode || 0, body }));
    }).on('error', reject);
  });
}

describe('MCP tools (end-to-end via in-memory transport)', () => {
  let client: Client;
  let server: McpServer;
  let projectDir: string;
  let cleanupProject: () => Promise<void>;
  let launch: LaunchResult;
  const openSockets: WebSocket[] = [];

  beforeAll(async () => {
    const temp = await createTempProject();
    projectDir = temp.dir;
    cleanupProject = temp.cleanup;

    // Wire an McpServer and a Client through a pair of in-memory transports.
    server = new McpServer({ name: 'test-server', version: '0.0.0' });
    registerTools(server);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await server.connect(serverTransport);
    client = new Client({ name: 'test-client', version: '0.0.0' });
    await client.connect(clientTransport);

    // 1F.2: launch the webview (HTTP + WS server) once for the whole suite.
    const res = await client.callTool({
      name: 'launch_webview',
      arguments: { projectDir, port: 19200 },
    });
    launch = parseToolResult(res);
  });

  afterAll(async () => {
    for (const ws of openSockets) {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    }
    await new Promise((r) => setTimeout(r, 100));
    try { await client.close(); } catch { /* ignore */ }
    try { await server.close(); } catch { /* ignore */ }
    await cleanupProject();
    resetServerState();
  });

  // ── 1F.2: launch_webview + page listing ───────────────────────
  describe('1F.2 launch & list pages', () => {
    it('launch_webview returns url, port, token and a message', () => {
      expect(launch.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
      expect(launch.port).toBeGreaterThanOrEqual(19200);
      expect(typeof launch.token).toBe('string');
      expect(launch.token.length).toBeGreaterThan(0);
      expect(launch.message).toContain(launch.url);
    });

    it('the HTTP server is actually up and serves the webview HTML', async () => {
      const res = await httpGet(launch.url);
      expect(res.status).toBe(200);
      expect(res.body).toContain('<!DOCTYPE html>');
    });

    it('list_pages returns the 2 sample pages', async () => {
      const res = await client.callTool({ name: 'list_pages', arguments: { projectDir } });
      const data = parseToolResult(res);
      expect(Array.isArray(data.pages)).toBe(true);
      expect(data.pages).toHaveLength(2);
      // scanPages() sorts via localeCompare (locale-dependent order), so only
      // assert presence, not ordering.
      const names = data.pages.map((p: any) => p.pageName);
      expect(names).toContain('首页');
      expect(names).toContain('用户管理');
    });

    it('get_page_content returns html and page-level markdown for 首页', async () => {
      const res = await client.callTool({
        name: 'get_page_content',
        arguments: { projectDir, pageName: '首页' },
      });
      const data = parseToolResult(res);
      expect(typeof data.html).toBe('string');
      expect(data.html).toContain('<!DOCTYPE html>');
      expect(data.readmePath).toBe('首页.md');
      expect(typeof data.markdown).toBe('string');
      expect(data.markdown).toContain('首页');
    });
  });

  // ── 1F.3: selection → markdown:updated → get_selection ────────
  describe('1F.3 selection & markdown', () => {
    it('node:selected triggers markdown:updated with sharedCount, and get_selection returns the node', async () => {
      const ws = await connectWs(launch.url, launch.token);
      openSockets.push(ws);
      await waitForMessage(ws, 'connected');

      wsSend(ws, 'node:selected', {
        selector: 'button[data-readme="操作按钮说明.md"]',
        tagName: 'button',
        dataReadme: '操作按钮说明.md',
        outerHTML: '<button class="btn-primary" data-readme="操作按钮说明.md">立即体验</button>',
        isInGlobalComponent: false,
      });

      const md = await waitForMessage(ws, 'markdown:updated');
      expect(md.payload.readmePath).toBe('操作按钮说明.md');
      expect(typeof md.payload.content).toBe('string');
      expect(md.payload.content).toContain('操作按钮说明');
      // Referenced by 1 button on 首页 + 3 buttons on 用户管理 = 4
      expect(md.payload.sharedCount).toBe(4);

      // The server stores the selection before issuing the markdown read,
      // so by the time markdown:updated arrives, get_selection can read it.
      const selRes = await client.callTool({ name: 'get_selection', arguments: {} });
      const selData = parseToolResult(selRes);
      expect(selData.selected).not.toBeNull();
      expect(selData.selected.dataReadme).toBe('操作按钮说明.md');
      expect(selData.selected.tagName).toBe('button');
      expect(selData.selected.selector).toBe('button[data-readme="操作按钮说明.md"]');
      expect(typeof selData.markdownContent).toBe('string');
      expect(selData.markdownContent).toContain('操作按钮说明');
      expect(selData.resolvedReadmePath).toBe('操作按钮说明.md');
    });

    it('get_node_markdown returns content and the shared reference count', async () => {
      const res = await client.callTool({
        name: 'get_node_markdown',
        arguments: { projectDir, readmePath: '操作按钮说明.md' },
      });
      const data = parseToolResult(res);
      expect(typeof data.content).toBe('string');
      expect(data.content).toContain('操作按钮说明');
      expect(data.referenceCount).toBe(4);
    });
  });
});
