import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { startHttpServer, resetServerState, wsBroker } from '../../server/http-server.js';
import { createTempProject } from '../helpers/setup.js';
import { connectWs, waitForMessage, wsSend } from '../helpers/ws-client.js';
import WebSocket from 'ws';
import type { ServerState } from '../../server/types.js';

describe('WebSocket communication', () => {
  let state: ServerState;
  let cleanupProject: () => Promise<void>;
  const openSockets: WebSocket[] = [];

  beforeAll(async () => {
    const temp = await createTempProject();
    cleanupProject = temp.cleanup;
    state = await startHttpServer(temp.dir, 19100);
  });

  afterAll(async () => {
    // Close all sockets opened during tests
    for (const ws of openSockets) {
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    }
    // Wait briefly for close frames to flush
    await new Promise((r) => setTimeout(r, 100));

    await cleanupProject();
    resetServerState();
  });

  /**
   * Helper: connect with the correct token and wait for the 'connected' message.
   * Returns the socket and the sessionId assigned by the server.
   */
  async function connectWithSession(): Promise<{ ws: WebSocket; sessionId: string }> {
    const ws = await connectWs(state.url, state.token);
    openSockets.push(ws);
    const connected = await waitForMessage(ws, 'connected');
    return { ws, sessionId: connected.payload.sessionId };
  }

  // ────────────────────────────────────────────────────────────
  describe('Connection', () => {
    it('connects with correct token and receives sessionId', async () => {
      const { ws, sessionId } = await connectWithSession();

      expect(ws.readyState).toBe(WebSocket.OPEN);
      expect(sessionId).toBeDefined();
      expect(typeof sessionId).toBe('string');
      expect(sessionId.length).toBeGreaterThan(0);
    });

    it('rejects connection with wrong token', async () => {
      await expect(connectWs(state.url, 'wrong-token')).rejects.toThrow();
    });
  });

  // ────────────────────────────────────────────────────────────
  describe('Message handling', () => {
    it('responds to get_page_list with page:list', async () => {
      const { ws } = await connectWithSession();

      wsSend(ws, 'get_page_list');
      const response = await waitForMessage(ws, 'page:list');

      expect(response.payload).toBeDefined();
      expect(Array.isArray(response.payload.pages)).toBe(true);
      expect(response.payload.pages.length).toBeGreaterThan(0);
    });

    it('responds to page:changed with page:content containing html and markdown', async () => {
      const { ws } = await connectWithSession();

      wsSend(ws, 'page:changed', { pageName: '首页' });
      const response = await waitForMessage(ws, 'page:content');

      expect(response.payload).toBeDefined();
      expect(typeof response.payload.html).toBe('string');
      expect(response.payload.html.length).toBeGreaterThan(0);
      expect(response.payload).toHaveProperty('markdown');
    });

    it('stores selection when node:selected is received', async () => {
      const { ws, sessionId } = await connectWithSession();

      wsSend(ws, 'node:selected', {
        selector: 'button[data-readme="操作按钮说明.md"]',
        tagName: 'button',
        dataReadme: '操作按钮说明.md',
        outerHTML: '<button>Click</button>',
        isInGlobalComponent: false,
      });

      // Give the server a moment to process the message
      await new Promise((r) => setTimeout(r, 100));

      const selection = wsBroker!.getSelection();
      expect(selection).not.toBeNull();
      expect(selection!.sessionId).toBe(sessionId);
      expect(selection!.tagName).toBe('button');
      expect(selection!.selector).toBe('button[data-readme="操作按钮说明.md"]');
      expect(selection!.dataReadme).toBe('操作按钮说明.md');
      expect(selection!.outerHTML).toBe('<button>Click</button>');
      expect(selection!.isInGlobalComponent).toBe(false);
    });

    it('returns error with PARSE_ERROR code on invalid JSON', async () => {
      const ws = await connectWs(state.url, state.token);
      openSockets.push(ws);
      // Consume the 'connected' message first
      await waitForMessage(ws, 'connected');

      // Send a raw non-JSON string
      ws.send('this is not json');

      const response = await waitForMessage(ws, 'error');
      expect(response.payload).toBeDefined();
      expect(response.payload.code).toBe('PARSE_ERROR');
    });
  });

  // ────────────────────────────────────────────────────────────
  describe('Session management', () => {
    it('has an entry in selectionStore for the session after node:selected', async () => {
      const { ws, sessionId } = await connectWithSession();

      wsSend(ws, 'node:selected', {
        selector: 'button[data-readme="操作按钮说明.md"]',
        tagName: 'button',
        dataReadme: '操作按钮说明.md',
        outerHTML: '<button>Click</button>',
        isInGlobalComponent: false,
      });

      // Give the server a moment to process
      await new Promise((r) => setTimeout(r, 100));

      expect(wsBroker!.selectionStore.has(sessionId)).toBe(true);
      const stored = wsBroker!.selectionStore.get(sessionId)!;
      expect(stored.tagName).toBe('button');
      expect(stored.dataReadme).toBe('操作按钮说明.md');
    });

    it('supports multiple messages on the same connection', async () => {
      const { ws } = await connectWithSession();

      // First message: request page list
      wsSend(ws, 'get_page_list');
      const listResponse = await waitForMessage(ws, 'page:list');
      expect(Array.isArray(listResponse.payload.pages)).toBe(true);

      // Second message: request page content
      wsSend(ws, 'page:changed', { pageName: '首页' });
      const contentResponse = await waitForMessage(ws, 'page:content');
      expect(typeof contentResponse.payload.html).toBe('string');

      // Third message: another page list to confirm the connection is still alive
      wsSend(ws, 'get_page_list');
      const listResponse2 = await waitForMessage(ws, 'page:list');
      expect(Array.isArray(listResponse2.payload.pages)).toBe(true);
    });
  });
});
