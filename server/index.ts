#!/usr/bin/env node

import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomBytes } from 'node:crypto';
import net from 'node:net';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { FileManager } from './file-manager.js';
import { WsBroker } from './ws-broker.js';
import type { ServerState, WsMessage } from './types.js';
import { registerTools } from './tools.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEBVIEW_DIR = path.resolve(__dirname, '..', 'webview');

// Allowed static file extensions for /project/:file route
const ALLOWED_EXT = new Set([
  '.html', '.md', '.css', '.svg', '.png', '.jpg', '.jpeg', '.gif', '.ico',
]);

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
};

// ── Global server state ──────────────────────────────────────

export let serverState: ServerState = {
  running: false,
  port: 0,
  url: '',
  token: '',
  projectDir: '',
};

export let fileManager: FileManager | null = null;
export let wsBroker: WsBroker | null = null;

// ── Port management ──────────────────────────────────────────

function tryBind(port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const tester = net.createServer();
    tester.once('error', (err: NodeJS.ErrnoException) => reject(err));
    tester.once('listening', () => {
      tester.close(() => resolve());
    });
    tester.listen(port, '127.0.0.1');
  });
}

async function findAvailablePort(startPort: number, maxRetries: number = 10): Promise<number> {
  for (let port = startPort; port < startPort + maxRetries; port++) {
    try {
      await tryBind(port);
      return port;
    } catch (e: any) {
      if (e.code !== 'EADDRINUSE') throw e;
    }
  }
  throw new Error(`无法在 ${startPort}-${startPort + maxRetries - 1} 范围内找到可用端口`);
}

// ── HTTP Server ──────────────────────────────────────────────

export async function startHttpServer(projectDir: string, preferredPort: number = 9527): Promise<ServerState> {
  // Idempotent: if already running, return existing state
  if (serverState.running) {
    return serverState;
  }

  const token = randomBytes(32).toString('hex');
  const port = await findAvailablePort(preferredPort);

  // Initialize file manager
  fileManager = new FileManager(projectDir);

  const httpServer = http.createServer(async (req, res) => {
    const url = new URL(req.url || '/', `http://127.0.0.1:${port}`);
    const pathname = url.pathname;

    try {
      // Route: / → webview/index.html
      if (pathname === '/' || pathname === '/index.html') {
        const content = await fs.readFile(path.join(WEBVIEW_DIR, 'index.html'), 'utf-8');
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(content);
        return;
      }

      // Route: /api/pages → list pages
      if (pathname === '/api/pages') {
        const pages = await fileManager!.scanPages();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ pages }));
        return;
      }

      // Route: /api/page/:name → page content
      const pageMatch = pathname.match(/^\/api\/page\/(.+)$/);
      if (pageMatch) {
        const pageName = decodeURIComponent(pageMatch[1]);
        const content = await fileManager!.readPageContent(pageName);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ...content, pageName }));
        return;
      }

      // Route: /static/:file → webview static assets
      if (pathname.startsWith('/static/')) {
        const fileName = pathname.slice('/static/'.length);
        const filePath = path.join(WEBVIEW_DIR, fileName);
        const ext = path.extname(fileName);
        if (!ALLOWED_EXT.has(ext) && ext !== '.js') {
          res.writeHead(403);
          res.end('Forbidden');
          return;
        }
        const content = await fs.readFile(filePath);
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        res.end(content);
        return;
      }

      // Route: /project/:file → project files (whitelist enforced)
      if (pathname.startsWith('/project/')) {
        const relPath = decodeURIComponent(pathname.slice('/project/'.length));
        const ext = path.extname(relPath);
        if (!ALLOWED_EXT.has(ext)) {
          res.writeHead(403);
          res.end('Forbidden: file type not allowed');
          return;
        }
        const content = await fileManager!.readFileContent(relPath);
        res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
        res.end(content);
        return;
      }

      // 404
      res.writeHead(404);
      res.end('Not Found');
    } catch (err: any) {
      const message = err.message || 'Internal Server Error';
      res.writeHead(500, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: message }));
    }
  });

  // Initialize WebSocket broker
  wsBroker = new WsBroker(httpServer, token);

  // Set up message handler for WebSocket messages that need file-manager
  wsBroker.onMessage = async (sessionId: string, message: WsMessage) => {
    switch (message.type) {
      case 'node:selected': {
        const sel = wsBroker!.selectionStore.get(sessionId);
        if (sel?.dataReadme) {
          try {
            const content = await fileManager!.readNodeMarkdown(sel.dataReadme);
            const refCount = await fileManager!.getReadmeReferenceCount(sel.dataReadme);
            wsBroker!.sendTo(sessionId, {
              type: 'markdown:updated',
              payload: { content, readmePath: sel.dataReadme, sharedCount: refCount },
            });
          } catch {
            wsBroker!.sendTo(sessionId, {
              type: 'markdown:updated',
              payload: { content: null, readmePath: sel.dataReadme, sharedCount: 0 },
            });
          }
        } else {
          // No data-readme, try page-level markdown
          wsBroker!.sendTo(sessionId, {
            type: 'markdown:updated',
            payload: { content: null, readmePath: null, sharedCount: 0 },
          });
        }
        break;
      }

      case 'page:changed': {
        const pageName = message.payload.pageName as string;
        try {
          const content = await fileManager!.readPageContent(pageName);
          wsBroker!.sendTo(sessionId, {
            type: 'page:content',
            payload: { ...content, pageName },
          });
        } catch (err: any) {
          wsBroker!.sendTo(sessionId, {
            type: 'error',
            payload: { message: err.message, code: 'PAGE_NOT_FOUND' },
          });
        }
        break;
      }

      case 'get_page_list': {
        const pages = await fileManager!.scanPages();
        wsBroker!.sendTo(sessionId, {
          type: 'page:list',
          payload: { pages },
        });
        break;
      }

      case 'get_chat_history': {
        const history = wsBroker!.getChatHistory(sessionId);
        wsBroker!.sendTo(sessionId, {
          type: 'chat:history',
          payload: { messages: history },
        });
        break;
      }
    }
  };

  // Start listening
  await new Promise<void>((resolve) => {
    httpServer.listen(port, '127.0.0.1', () => resolve());
  });

  serverState = {
    running: true,
    port,
    url: `http://127.0.0.1:${port}`,
    token,
    projectDir,
  };

  return serverState;
}

// ── MCP Server ───────────────────────────────────────────────

const server = new McpServer({
  name: 'html-markdown-designer',
  version: '0.1.0',
});

// Register all MCP tools
registerTools(server);

// Start stdio transport
const transport = new StdioServerTransport();
await server.connect(transport);
