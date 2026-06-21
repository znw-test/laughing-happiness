import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createServer } from 'node:http';
import type { Server as HttpServer } from 'node:http';
import { WebSocket } from 'ws';
import { WsBroker } from '../../server/ws-broker.js';
import type { SelectionInfo, ChatMessage } from '../../server/types.js';

/**
 * Helper: create a WsBroker backed by a non-listening HttpServer.
 * The server is never started — we only need it so the WsBroker
 * constructor can attach its 'upgrade' listener.
 */
function createBroker(): WsBroker {
  const httpServer: HttpServer = createServer();
  return new WsBroker(httpServer, 'test-token');
}

/**
 * Helper: build a mock WebSocket that looks open and records sends.
 */
function createMockWs(): WebSocket & { send: ReturnType<typeof vi.fn> } {
  const mock = {
    readyState: WebSocket.OPEN, // 1
    send: vi.fn(),
    on: vi.fn(),
    once: vi.fn(),
    off: vi.fn(),
    close: vi.fn(),
    ping: vi.fn(),
    pong: vi.fn(),
    terminate: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    removeAllListeners: vi.fn(),
    emit: vi.fn(),
    listeners: vi.fn(() => []),
    listenerCount: vi.fn(() => 0),
    eventNames: vi.fn(() => []),
    rawListeners: vi.fn(() => []),
    prependListener: vi.fn(),
    prependOnceListener: vi.fn(),
    setMaxListeners: vi.fn(),
    getMaxListeners: vi.fn(() => 10),
  } as unknown as WebSocket & { send: ReturnType<typeof vi.fn> };
  return mock;
}

// ---------------------------------------------------------------------------

describe('WsBroker', () => {
  let broker: WsBroker;

  beforeEach(() => {
    broker = createBroker();
  });

  // ── addChatMessage / getChatHistory ───────────────────────────

  describe('addChatMessage / getChatHistory', () => {
    const makeMessage = (i: number): ChatMessage => ({
      id: `msg-${i}`,
      role: 'user',
      text: `Message ${i}`,
      timestamp: Date.now() + i,
    });

    it('stores and retrieves messages for a session', () => {
      const sid = 'session-1';
      const m1 = makeMessage(1);
      const m2 = makeMessage(2);

      broker.addChatMessage(sid, m1);
      broker.addChatMessage(sid, m2);

      const history = broker.getChatHistory(sid);
      expect(history).toHaveLength(2);
      expect(history[0]).toEqual(m1);
      expect(history[1]).toEqual(m2);
    });

    it('caps history at 200 messages (evicts oldest)', () => {
      const sid = 'session-cap';

      for (let i = 0; i < 201; i++) {
        broker.addChatMessage(sid, makeMessage(i));
      }

      const history = broker.getChatHistory(sid);
      expect(history).toHaveLength(200);

      // The first message (msg-0) should have been shifted out.
      expect(history[0].id).toBe('msg-1');
      // The last message should be the 201st one we added (msg-200).
      expect(history[history.length - 1].id).toBe('msg-200');
    });

    it('returns empty array for unknown sessionId', () => {
      expect(broker.getChatHistory('does-not-exist')).toEqual([]);
    });
  });

  // ── getSelection ──────────────────────────────────────────────

  describe('getSelection', () => {
    const makeSelection = (sid: string, ts: number): SelectionInfo => ({
      sessionId: sid,
      selector: `#el-${sid}`,
      tagName: 'div',
      outerHTML: `<div id="el-${sid}"></div>`,
      isInGlobalComponent: false,
      timestamp: ts,
    });

    it('returns null when no selections exist', () => {
      expect(broker.getSelection()).toBeNull();
    });

    it('returns the most recently stored selection when multiple exist', () => {
      const older = makeSelection('sess-a', 1000);
      const newer = makeSelection('sess-b', 2000);

      broker.selectionStore.set('sess-a', older);
      broker.selectionStore.set('sess-b', newer);

      const result = broker.getSelection();
      expect(result).not.toBeNull();
      expect(result!.sessionId).toBe('sess-b');
      expect(result!.timestamp).toBe(2000);
    });

    it('correctly compares timestamps across multiple sessions', () => {
      broker.selectionStore.set('s1', makeSelection('s1', 500));
      broker.selectionStore.set('s2', makeSelection('s2', 300));
      broker.selectionStore.set('s3', makeSelection('s3', 900));
      broker.selectionStore.set('s4', makeSelection('s4', 100));

      const result = broker.getSelection();
      expect(result).not.toBeNull();
      expect(result!.sessionId).toBe('s3');
      expect(result!.timestamp).toBe(900);
    });
  });

  // ── hasConnections ────────────────────────────────────────────

  describe('hasConnections', () => {
    it('returns false when no connections exist', () => {
      expect(broker.hasConnections()).toBe(false);
    });
  });

  // ── broadcast and sendTo ──────────────────────────────────────

  describe('broadcast and sendTo', () => {
    it('broadcast() sends to all connections', () => {
      const ws1 = createMockWs();
      const ws2 = createMockWs();
      const ws3 = createMockWs();

      const connections: Map<string, WebSocket> = (broker as any).connections;
      connections.set('sess-1', ws1);
      connections.set('sess-2', ws2);
      connections.set('sess-3', ws3);

      broker.broadcast({ type: 'ping', payload: { value: 42 } });

      const expected = JSON.stringify({ type: 'ping', payload: { value: 42 } });

      expect(ws1.send).toHaveBeenCalledOnce();
      expect(ws1.send).toHaveBeenCalledWith(expected);

      expect(ws2.send).toHaveBeenCalledOnce();
      expect(ws2.send).toHaveBeenCalledWith(expected);

      expect(ws3.send).toHaveBeenCalledOnce();
      expect(ws3.send).toHaveBeenCalledWith(expected);
    });

    it('broadcast() skips connections that are not OPEN', () => {
      const openWs = createMockWs();
      const closedWs = createMockWs();
      (closedWs as any).readyState = WebSocket.CLOSED; // 3

      const connections: Map<string, WebSocket> = (broker as any).connections;
      connections.set('open-sess', openWs);
      connections.set('closed-sess', closedWs);

      broker.broadcast({ type: 'hello', payload: {} });

      expect(openWs.send).toHaveBeenCalledOnce();
      expect(closedWs.send).not.toHaveBeenCalled();
    });

    it('sendTo() sends only to the specified session', () => {
      const ws1 = createMockWs();
      const ws2 = createMockWs();

      const connections: Map<string, WebSocket> = (broker as any).connections;
      connections.set('target', ws1);
      connections.set('other', ws2);

      broker.sendTo('target', { type: 'update', payload: { file: 'a.html' } });

      const expected = JSON.stringify({
        type: 'update',
        payload: { file: 'a.html' },
      });

      expect(ws1.send).toHaveBeenCalledOnce();
      expect(ws1.send).toHaveBeenCalledWith(expected);
      expect(ws2.send).not.toHaveBeenCalled();
    });

    it('sendTo() does nothing for an unknown sessionId', () => {
      const ws1 = createMockWs();
      const connections: Map<string, WebSocket> = (broker as any).connections;
      connections.set('known', ws1);

      // Should not throw
      broker.sendTo('unknown-session', { type: 'noop', payload: {} });

      expect(ws1.send).not.toHaveBeenCalled();
    });

    it('sendTo() skips sending when the connection is not OPEN', () => {
      const ws = createMockWs();
      (ws as any).readyState = WebSocket.CLOSING; // 2

      const connections: Map<string, WebSocket> = (broker as any).connections;
      connections.set('closing', ws);

      broker.sendTo('closing', { type: 'test', payload: {} });

      expect(ws.send).not.toHaveBeenCalled();
    });
  });
});
