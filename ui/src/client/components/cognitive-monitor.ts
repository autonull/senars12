import { css, html, LitElement } from 'lit';
import { customElement, property, state } from 'lit/decorators.js';
import {
  $cognitiveStreamEventCount,
  $cognitiveStreamEventsByType,
  $cognitiveStreamLastEvent,
  $cognitiveStreamStatus,
  connectCognitiveStream,
  disconnectCognitiveStream,
  getCognitiveStreamState,
  subscribeCognitiveStream,
} from '../core';

/**
 * Cognitive Monitor Panel - Real-time display of cognitive events from /cognitive-stream
 * Part of O4: Real-time UI integration
 */
@customElement('cognitive-monitor')
export class CognitiveMonitor extends LitElement {
  @property({ type: Boolean }) autoConnect = true;
  @state() private status = 'disconnected';
  @state() private lastEvent: ReturnType<typeof getCognitiveStreamState>['lastEvent'] = null;
  @state() private eventCount = 0;
  @state() private eventsByType: Record<string, number> = {};
  private unsubscribe?: () => void;

  override connectedCallback(): void {
    super.connectedCallback();
    this.unsubscribe = subscribeCognitiveStream((state) => {
      this.status = state.status;
      this.lastEvent = state.lastEvent;
      this.eventCount = state.eventCount;
      this.eventsByType = state.eventsByType;
    });

    const current = getCognitiveStreamState();
    this.status = current.status;
    this.lastEvent = current.lastEvent;
    this.eventCount = current.eventCount;
    this.eventsByType = current.eventsByType;

    if (this.autoConnect && current.status === 'disconnected') {
      connectCognitiveStream();
    }
  }

  override disconnectedCallback(): void {
    super.disconnectedCallback();
    this.unsubscribe?.();
  }

  private handleConnect(): void {
    connectCognitiveStream();
  }

  private handleDisconnect(): void {
    disconnectCognitiveStream();
  }

  private formatEventType(type: string): string {
    return type
      .replace(/\./g, ' ')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
  }

  private formatPayload(payload: Record<string, unknown>): string {
    try {
      return JSON.stringify(payload, null, 2).slice(0, 500);
    } catch {
      return String(payload);
    }
  }

  override render() {
    const eventTypes = Object.entries(this.eventsByType)
      .sort(([, a], [, b]) => b - a)
      .slice(0, 10);

    return html`
      <div class="cognitive-monitor">
        <div class="monitor-header">
          <h3>Cognitive Stream Monitor</h3>
          <div class="status-indicator">
            <span class="status-dot ${this.status}"></span>
            <span class="status-text">${this.status}</span>
          </div>
        </div>

        <div class="monitor-controls">
          <button @click=${this.handleConnect} ?disabled=${this.status === 'connected' || this.status === 'connecting'}>
            Connect
          </button>
          <button @click=${this.handleDisconnect} ?disabled=${this.status === 'disconnected'}>
            Disconnect
          </button>
        </div>

        <div class="monitor-stats">
          <div class="stat">
            <span class="stat-value">${this.eventCount}</span>
            <span class="stat-label">Total Events</span>
          </div>
          <div class="stat">
            <span class="stat-value">${Object.keys(this.eventsByType).length}</span>
            <span class="stat-label">Event Types</span>
          </div>
        </div>

        ${
          eventTypes.length > 0
            ? html`
              <div class="event-types">
                <h4>Event Types</h4>
                <ul>
                  ${eventTypes.map(
                    ([type, count]) => html`
                      <li>
                        <span class="type-name">${this.formatEventType(type)}</span>
                        <span class="type-count">${count}</span>
                      </li>
                    `
                  )}
                </ul>
              </div>
            `
            : html``
        }

        ${
          this.lastEvent
            ? html`
              <div class="last-event">
                <h4>Last Event</h4>
                <div class="event-detail">
                  <div class="event-meta">
                    <span class="event-type">${this.formatEventType(this.lastEvent.type)}</span>
                    <span class="event-time"
                      >${new Date(this.lastEvent.timestamp).toLocaleTimeString()}</span
                    >
                    <span class="event-engine">${this.lastEvent.engine}</span>
                  </div>
                  <pre class="event-payload">${this.formatPayload(this.lastEvent.payload)}</pre>
                </div>
              </div>
            `
            : html``
        }
      </div>
    `;
  }

  static override styles = css`
    :host {
      display: block;
      font-family: var(--font-mono, monospace);
      font-size: 12px;
      line-height: 1.5;
      color: var(--fg, #e0e0e0);
      background: var(--bg-elevated, #1e1e1e);
      border: 1px solid var(--border, #333);
      border-radius: 8px;
      overflow: hidden;
    }

    .cognitive-monitor {
      padding: 16px;
    }

    .monitor-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--border, #333);
    }

    .monitor-header h3 {
      margin: 0;
      font-size: 14px;
      font-weight: 600;
    }

    .status-indicator {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .status-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
    }

    .status-dot.connected {
      background: #4ade80;
      box-shadow: 0 0 8px #4ade80;
    }

    .status-dot.connecting,
    .status-dot.reconnecting {
      background: #fbbf24;
      box-shadow: 0 0 8px #fbbf24;
      animation: pulse 1s infinite;
    }

    .status-dot.disconnected {
      background: #6b7280;
    }

    @keyframes pulse {
      0%, 100% { opacity: 1; }
      50% { opacity: 0.5; }
    }

    .status-text {
      text-transform: capitalize;
      font-size: 11px;
    }

    .monitor-controls {
      display: flex;
      gap: 8px;
      margin-bottom: 16px;
    }

    .monitor-controls button {
      padding: 6px 12px;
      font-size: 11px;
      border: 1px solid var(--border, #333);
      background: var(--bg, #1a1a1a);
      color: var(--fg, #e0e0e0);
      border-radius: 4px;
      cursor: pointer;
      transition: all 0.15s;
    }

    .monitor-controls button:hover:not(:disabled) {
      background: var(--accent, #3b82f6);
      border-color: var(--accent, #3b82f6);
    }

    .monitor-controls button:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }

    .monitor-stats {
      display: flex;
      gap: 24px;
      margin-bottom: 16px;
      padding: 12px;
      background: var(--bg, #1a1a1a);
      border-radius: 6px;
    }

    .stat {
      display: flex;
      flex-direction: column;
      align-items: center;
    }

    .stat-value {
      font-size: 24px;
      font-weight: 700;
      color: var(--accent, #3b82f6);
    }

    .stat-label {
      font-size: 10px;
      color: var(--fg-muted, #888);
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .event-types {
      margin-bottom: 16px;
    }

    .event-types h4 {
      margin: 0 0 8px;
      font-size: 12px;
      font-weight: 600;
    }

    .event-types ul {
      list-style: none;
      padding: 0;
      margin: 0;
    }

    .event-types li {
      display: flex;
      justify-content: space-between;
      padding: 4px 0;
      border-bottom: 1px solid var(--border, #333);
    }

    .event-types li:last-child {
      border-bottom: none;
    }

    .type-name {
      color: var(--fg, #e0e0e0);
    }

    .type-count {
      color: var(--accent, #3b82f6);
      font-weight: 600;
    }

    .last-event {
      padding-top: 12px;
      border-top: 1px solid var(--border, #333);
    }

    .last-event h4 {
      margin: 0 0 8px;
      font-size: 12px;
      font-weight: 600;
    }

    .event-detail {
      background: var(--bg, #1a1a1a);
      border-radius: 6px;
      overflow: hidden;
    }

    .event-meta {
      display: flex;
      gap: 12px;
      padding: 8px 12px;
      background: var(--bg-elevated, #1e1e1e);
      border-bottom: 1px solid var(--border, #333);
      font-size: 11px;
    }

    .event-type {
      font-weight: 600;
      color: var(--accent, #3b82f6);
    }

    .event-time {
      color: var(--fg-muted, #888);
    }

    .event-engine {
      color: var(--fg-muted, #888);
      text-transform: capitalize;
    }

    .event-payload {
      margin: 0;
      padding: 12px;
      font-size: 10px;
      overflow-x: auto;
      max-height: 200px;
      white-space: pre-wrap;
      word-break: break-word;
    }
  `;
}

declare global {
  interface HTMLElementTagNameMap {
    'cognitive-monitor': CognitiveMonitor;
  }
}
