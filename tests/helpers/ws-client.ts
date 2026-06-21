import WebSocket from 'ws';

/**
 * Connect to a WebSocket server with token auth and return the socket.
 *
 * On loopback the server's first message (e.g. 'connected') can be received
 * and emitted in the same tick as the 'open' event — before the caller
 * (which awaits this promise) has had a chance to attach a 'message'
 * listener, causing the message to be dropped. To make this deterministic we
 * buffer any messages that arrive before the caller attaches its first
 * 'message' listener, then replay them once such a listener is attached.
 */
export function connectWs(url: string, token: string): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${url}/ws?token=${token}`);

    // Capture messages that arrive before the caller registers a listener.
    const earlyMessages: string[] = [];
    const earlyHandler = (data: WebSocket.RawData) => {
      earlyMessages.push(data.toString());
    };
    ws.on('message', earlyHandler);

    // When the caller attaches its first 'message' listener, stop buffering
    // and replay the captured messages on the next tick — by which point the
    // caller's listener is already registered (EventEmitter emits
    // 'newListener' *before* the listener is actually added).
    const onNewListener = (event: string | symbol) => {
      if (event !== 'message') return;
      ws.off('newListener', onNewListener);
      ws.off('message', earlyHandler);
      const pending = earlyMessages.splice(0);
      if (pending.length === 0) return;
      process.nextTick(() => {
        for (const raw of pending) {
          ws.emit('message', Buffer.from(raw), false);
        }
      });
    };
    ws.on('newListener', onNewListener);

    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

/**
 * Wait for a specific message type from a WebSocket connection.
 */
export function waitForMessage(
  ws: WebSocket,
  type: string,
  timeoutMs: number = 5000,
): Promise<any> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`Timeout waiting for message type: ${type}`)),
      timeoutMs,
    );
    function handler(data: WebSocket.RawData) {
      const msg = JSON.parse(data.toString());
      if (msg.type === type) {
        ws.off('message', handler);
        clearTimeout(timer);
        resolve(msg);
      }
    }
    ws.on('message', handler);
  });
}

/**
 * Send a JSON message through WebSocket.
 */
export function wsSend(ws: WebSocket, type: string, payload: Record<string, any> = {}): void {
  ws.send(JSON.stringify({ type, payload }));
}
