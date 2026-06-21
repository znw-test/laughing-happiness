import { WebSocketServer, WebSocket } from 'ws';
import type { IncomingMessage } from 'node:http';
import type { Server as HttpServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import type { SelectionInfo, ChatMessage, WsMessage } from './types.js';

const MAX_CHAT_HISTORY = 200;

export class WsBroker {
  private wss: WebSocketServer;
  private connections: Map<string, WebSocket> = new Map();       // sessionId → ws
  private sessionMeta: Map<string, { ip: string }> = new Map();  // sessionId → meta
  selectionStore: Map<string, SelectionInfo> = new Map();         // sessionId → current selection
  chatHistory: Map<string, ChatMessage[]> = new Map();            // sessionId → chat messages

  constructor(httpServer: HttpServer, private token: string) {
    this.wss = new WebSocketServer({ noServer: true });

    httpServer.on('upgrade', (request: IncomingMessage, socket, head) => {
      this.handleUpgrade(request, socket, head);
    });

    this.wss.on('connection', (ws: WebSocket, sessionId: string) => {
      this.handleConnection(ws, sessionId);
    });
  }

  // ── Connection management ──────────────────────────────────

  private handleUpgrade(request: IncomingMessage, socket: any, head: Buffer) {
    const url = new URL(request.url || '', 'http://localhost');
    const wsPath = url.pathname;
    const requestToken = url.searchParams.get('token');

    // Only handle /ws path
    if (wsPath !== '/ws') {
      socket.destroy();
      return;
    }

    // Token auth
    if (requestToken !== this.token) {
      socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
      socket.destroy();
      return;
    }

    this.wss.handleUpgrade(request, socket, head, (ws) => {
      const sessionId = randomUUID();
      this.connections.set(sessionId, ws);
      this.sessionMeta.set(sessionId, { ip: request.socket.remoteAddress || 'unknown' });
      this.wss.emit('connection', ws, sessionId);
    });
  }

  private handleConnection(ws: WebSocket, sessionId: string) {
    // Send connected message with sessionId
    this.sendTo(sessionId, {
      type: 'connected',
      payload: { sessionId },
    });

    ws.on('message', (data) => {
      try {
        const message: WsMessage = JSON.parse(data.toString());
        this.handleMessage(sessionId, message);
      } catch {
        this.sendTo(sessionId, {
          type: 'error',
          payload: { message: '消息格式错误，需要 JSON', code: 'PARSE_ERROR' },
        });
      }
    });

    ws.on('close', () => {
      this.connections.delete(sessionId);
      // Keep selectionStore and chatHistory for reconnection
    });

    ws.on('error', () => {
      this.connections.delete(sessionId);
    });
  }

  // ── Message routing ────────────────────────────────────────

  /**
   * Callback set by index.ts / tools.ts to handle messages that need
   * file-manager or other server context.
   */
  onMessage?: (sessionId: string, message: WsMessage) => void;

  private handleMessage(sessionId: string, message: WsMessage) {
    switch (message.type) {
      case 'connect': {
        // Reconnection with previous sessionId
        const prevId = message.payload.sessionId as string;
        if (prevId && this.selectionStore.has(prevId)) {
          // Restore selection from previous session
          const prevSelection = this.selectionStore.get(prevId)!;
          this.selectionStore.set(sessionId, { ...prevSelection, sessionId });
        }
        break;
      }

      case 'node:selected': {
        const info: SelectionInfo = {
          sessionId,
          selector: message.payload.selector,
          tagName: message.payload.tagName,
          id: message.payload.id,
          className: message.payload.className,
          dataReadme: message.payload.dataReadme,
          outerHTML: message.payload.outerHTML,
          isInGlobalComponent: message.payload.isInGlobalComponent ?? false,
          globalComponentName: message.payload.globalComponentName,
          timestamp: Date.now(),
        };
        this.selectionStore.set(sessionId, info);

        // Delegate to external handler (reads markdown, sends response)
        if (this.onMessage) {
          this.onMessage(sessionId, message);
        }
        break;
      }

      case 'page:changed':
      case 'get_page_list':
      case 'get_chat_history':
      case 'chat:message':
        // Delegate to external handler
        if (this.onMessage) {
          this.onMessage(sessionId, message);
        }
        break;

      default:
        if (this.onMessage) {
          this.onMessage(sessionId, message);
        }
    }
  }

  // ── Sending ────────────────────────────────────────────────

  /**
   * Send a message to all connected clients.
   */
  broadcast(message: WsMessage): void {
    const data = JSON.stringify(message);
    for (const ws of this.connections.values()) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(data);
      }
    }
  }

  /**
   * Send a message to a specific session.
   */
  sendTo(sessionId: string, message: WsMessage): void {
    const ws = this.connections.get(sessionId);
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(message));
    }
  }

  // ── State queries ──────────────────────────────────────────

  /**
   * Get the most recently updated selection across all sessions.
   */
  getSelection(): SelectionInfo | null {
    let latest: SelectionInfo | null = null;
    for (const info of this.selectionStore.values()) {
      if (!latest || (info as any).timestamp > (latest as any).timestamp) {
        latest = info;
      }
    }
    return latest;
  }

  /**
   * Get chat history for a session.
   */
  getChatHistory(sessionId: string): ChatMessage[] {
    return this.chatHistory.get(sessionId) || [];
  }

  /**
   * Add a chat message to history (capped at MAX_CHAT_HISTORY).
   */
  addChatMessage(sessionId: string, message: ChatMessage): void {
    if (!this.chatHistory.has(sessionId)) {
      this.chatHistory.set(sessionId, []);
    }
    const history = this.chatHistory.get(sessionId)!;
    history.push(message);
    if (history.length > MAX_CHAT_HISTORY) {
      history.shift();
    }
  }

  /**
   * Check if any clients are connected.
   */
  hasConnections(): boolean {
    return this.connections.size > 0;
  }
}
