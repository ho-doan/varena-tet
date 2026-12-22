/** Same-origin Sites transport. Keep commands ordered and never replay a
 * move after an ambiguous network failure. The client resumes its seat. */
export class ArenaHttp {
  readonly url: string;
  readyState: number = WebSocket.CONNECTING;
  onmessage?: (event: { data: string }) => void;
  onclose?: () => void;
  private token?: string;
  private version?: number;
  private inRoom = false;
  private timer?: ReturnType<typeof setTimeout>;
  private busy = false;
  private pending: string[] = [];

  constructor(url: string) {
    this.url = url;
    void this.exchange();
  }

  send(data: string) {
    if (this.readyState !== WebSocket.OPEN) return;
    this.pending.push(data);
    if (!this.busy) void this.exchange();
  }

  close() {
    if (this.readyState === WebSocket.CLOSED) return;
    this.readyState = WebSocket.CLOSED;
    clearTimeout(this.timer);
    if (this.token) {
      void fetch(this.url, {
        method: 'POST', keepalive: true, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: this.token, command: { type: 'disconnect' } }),
      }).catch(() => {});
    }
    this.onclose?.();
  }

  private async exchange() {
    clearTimeout(this.timer);
    this.busy = true;
    const next = this.pending.shift();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 9_000);
    try {
      const response = await fetch(this.url, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({ token: this.token, version: this.version, command: next && JSON.parse(next) }),
      });
      if (!response.ok) throw new Error('Arena unavailable');
      const { token, version, messages } = await response.json();
      if (this.readyState === WebSocket.CLOSED) return;
      this.token = token;
      this.version = version;
      this.readyState = WebSocket.OPEN;
      for (const message of messages) {
        if (message.type === 'room:state') this.inRoom = true;
        if (message.type === 'room:left') this.inRoom = false;
        this.onmessage?.({ data: JSON.stringify(message) });
      }
    } catch {
      this.close();
    } finally {
      this.busy = false;
      clearTimeout(timeout);
      if (this.readyState === WebSocket.OPEN) {
        const delay = this.pending.length ? 0 : this.inRoom ? 550 : 2400;
        this.timer = setTimeout(() => void this.exchange(), delay);
      }
    }
  }
}
