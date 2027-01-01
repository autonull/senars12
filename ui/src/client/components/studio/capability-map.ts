/**
 * Capability map — generated product map over capability-manifest/inventory:
 * faculties → oracle operations → tests/sources, with category/status filters
 * and honest slash-command parity states.
 */
import { css, html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import {
  CAPABILITY_STATUSES,
  capabilityMap,
  filterCapabilityEntries,
  type CapabilityMapEntry,
  type CapabilityStatus,
} from '../../core/capability-map';
import { defineSurface, SurfaceComponent } from '../../core/surface';
import { panelStyles } from './studio-api';
import '../primitives/empty-state';

const statusClass = (status: string): string => status.replace(/\s+/g, '-');

@customElement('s-capability-map')
export class SCapabilityMap extends SurfaceComponent {
  static override styles = [
    panelStyles,
    css`
      .filters { display: flex; gap: var(--spacing-scale-2); flex-wrap: wrap; align-items: end; }
      label { display: flex; flex-direction: column; gap: 2px; font-size: var(--typography-scale-xs); color: var(--colors-semantic-text-secondary); }
      .summary { display: flex; gap: var(--spacing-scale-2); flex-wrap: wrap; font-size: var(--typography-scale-xs); }
      .pill { border: 1px solid var(--colors-semantic-border-subtle); border-radius: 999px; padding: 1px 8px; }
      .pill.UI-wired { color: var(--colors-epistemic-verified-primary); }
      .pill.CLI-only, .pill.protocol-ready { color: var(--colors-epistemic-unknown-primary); }
      .pill.missing-probe { color: var(--colors-primitive-error); }
      .entries { display: flex; flex-direction: column; max-height: 320px; overflow: auto; }
      .entry { display: grid; grid-template-columns: minmax(180px, 1.4fr) 110px 120px 80px; gap: var(--spacing-scale-2); text-align: left; border: 0; border-bottom: 1px solid var(--colors-semantic-border-subtle); background: transparent; color: inherit; font: inherit; padding: var(--spacing-scale-1) 2px; cursor: pointer; }
      .entry:hover, .entry[aria-selected='true'] { background: var(--colors-semantic-bg-panel-hover); }
      .entry .id { overflow-wrap: anywhere; }
      .soft { color: var(--colors-semantic-text-muted); font-size: var(--typography-scale-xs); }
      .detail { border: 1px solid var(--colors-semantic-border-subtle); border-radius: var(--borderRadius-component-panel); padding: var(--spacing-scale-2); margin-top: var(--spacing-scale-2); }
      .detail h4 { margin: 0 0 var(--spacing-scale-1); }
      .chip { display: inline-block; border: 1px solid var(--colors-semantic-border-subtle); border-radius: 4px; padding: 0 4px; margin: 0 4px 2px 0; font-size: var(--typography-scale-xs); }
      .command-row { display: grid; grid-template-columns: 130px 110px minmax(0, 1fr); gap: var(--spacing-scale-2); padding: 2px 0; border-bottom: 1px solid var(--colors-semantic-border-subtle); font-size: var(--typography-scale-xs); }
    `,
  ];

  @state() private category: string | 'all' = 'all';
  @state() private status: CapabilityStatus | 'all' = 'all';
  @state() private query = '';
  @state() private selectedId = '';

  protected override surfaceState(): 'empty' | 'ready' {
    return capabilityMap.entries.length === 0 ? 'empty' : 'ready';
  }

  protected override surfaceApi() {
    return {
      map: () => capabilityMap,
      filtered: () => this.filtered(),
      category: () => this.category,
      status: () => this.status,
      query: () => this.query,
      selected: () => capabilityMap.entries.find((entry) => entry.id === this.selectedId) ?? null,
      setCategory: (category: string) => {
        this.category = category || 'all';
      },
      setStatus: (status: CapabilityStatus | 'all') => {
        this.status = status;
      },
      setQuery: (query: string) => {
        this.query = query;
      },
      select: (id: string) => {
        this.selectedId = id;
      },
    };
  }

  private filtered(): CapabilityMapEntry[] {
    return filterCapabilityEntries(capabilityMap.entries, {
      category: this.category,
      status: this.status,
      query: this.query,
    });
  }

  private renderDetail(entry: CapabilityMapEntry) {
    return html`<div class="detail" data-action="capability-detail" data-capability=${entry.id}>
      <h4>${entry.name} <span class="soft">${entry.id}</span></h4>
      <p>${entry.behavior}</p>
      <div class="summary">
        <span class="pill ${statusClass(entry.status)}">${entry.status}</span>
        <span class="soft">${entry.availability.available ? 'available' : 'unavailable'}${entry.availability.reason ? ` — ${entry.availability.reason}` : ''}</span>
      </div>
      <div class="soft">category: ${entry.category} · owner: ${entry.owner}</div>
      <div><strong>Depends on</strong>${entry.dependsOn.length
        ? html` ${entry.dependsOn.map((dep) => html`<span class="chip">${dep}</span>`)}`
        : html` <span class="soft">none</span>`}</div>
      <div><strong>Tests</strong>${entry.tests.length
        ? html` ${entry.tests.map((path) => html`<div class="soft mono">${path}</div>`)}`
        : html` <span class="soft">no behavioral test recorded</span>`}</div>
      <div><strong>Sources</strong>${entry.sources.length
        ? html` ${entry.sources.map((path) => html`<div class="soft mono">${path}</div>`)}`
        : html` <span class="soft">none</span>`}</div>
    </div>`;
  }

  protected override renderEmpty() {
    return html`<s-empty-state
      icon="tool"
      heading="Capability map is empty"
      description="Regenerate the capability map from the manifest and inventory."
    ></s-empty-state>`;
  }

  protected override renderBody(): TemplateResult {
    const entries = this.filtered();
    const selected = capabilityMap.entries.find((entry) => entry.id === this.selectedId);
    return html`
      <div class="head">
        <strong>Capability map</strong>
        <span class="muted">${entries.length} / ${capabilityMap.entries.length} capabilities</span>
      </div>
      <div class="body">
        <div class="summary" aria-label="Status summary">
          ${CAPABILITY_STATUSES.map((status) => html`
            <span class="pill ${statusClass(status)}" data-summary=${status}>${status}: ${capabilityMap.summary[status] ?? 0}</span>`)}
        </div>
        <div class="filters">
          <label>Category
            <select data-filter="category" @change=${(e: Event) => {
              this.category = (e.target as HTMLSelectElement).value;
            }}>
              <option value="all" ?selected=${this.category === 'all'}>All categories</option>
              ${capabilityMap.categories.map((category) => html`
                <option value=${category} ?selected=${this.category === category}>${category}</option>`)}
            </select>
          </label>
          <label>Status
            <select data-filter="status" @change=${(e: Event) => {
              this.status = (e.target as HTMLSelectElement).value as CapabilityStatus | 'all';
            }}>
              <option value="all" ?selected=${this.status === 'all'}>All statuses</option>
              ${CAPABILITY_STATUSES.map((status) => html`
                <option value=${status} ?selected=${this.status === status}>${status}</option>`)}
            </select>
          </label>
          <label>Search
            <input data-filter="query" .value=${this.query} placeholder="faculty, oracle, source…"
              @input=${(e: Event) => {
                this.query = (e.target as HTMLInputElement).value;
              }} />
          </label>
        </div>
        ${entries.length === 0
          ? html`<s-empty-state
              icon="tool"
              heading="No capabilities match"
              description="Clear the category/status filter or search query."
            ></s-empty-state>`
          : html`<div class="entries" role="list">
              ${entries.map((entry) => html`
                <button class="entry" role="listitem" data-capability-row=${entry.id} data-status=${entry.status}
                  aria-selected=${String(entry.id === this.selectedId)}
                  @click=${() => {
                    this.selectedId = entry.id;
                  }}>
                  <span class="id">${entry.name}<br><span class="soft">${entry.id}</span></span>
                  <span class="soft">${entry.category}</span>
                  <span class="pill ${statusClass(entry.status)}">${entry.status}</span>
                  <span class="soft">${entry.tests.length} test(s)</span>
                </button>`)}
            </div>`}
        ${selected ? this.renderDetail(selected) : nothing}
        <details open>
          <summary>Slash command parity (${capabilityMap.slashCommands.length})</summary>
          ${capabilityMap.slashCommands.map((entry) => html`
            <div class="command-row" data-slash-command=${entry.command} data-status=${entry.status}>
              <strong>${entry.command}</strong>
              <span class="pill ${statusClass(entry.status)}">${entry.status}</span>
              <span class="soft">${entry.description}${entry.reason ? ` — ${entry.reason}` : ''}${entry.surface ? ` · surface ${entry.surface}` : ''}</span>
            </div>`)}
        </details>
        <details>
          <summary>Oracle operations (${capabilityMap.oracleOperations.length})</summary>
          ${capabilityMap.oracleOperations.map((entry) => html`
            <div class="command-row" data-oracle-operation=${entry.id} data-status=${entry.status}>
              <strong>${entry.id}</strong>
              <span class="pill ${statusClass(entry.status)}">${entry.status}</span>
              <span class="soft">used by ${entry.usedBy.length} capabilit${entry.usedBy.length === 1 ? 'y' : 'ies'}${entry.availability.reason ? ` — ${entry.availability.reason}` : ''}</span>
            </div>`)}
        </details>
      </div>`;
  }
}

defineSurface(
  {
    id: 'capability-map',
    title: 'Capability Map',
    group: 'studio',
    a11y: { role: 'region' },
    capability: 'uiControl',
    placement: 'panel',
  },
  SCapabilityMap
);

declare global {
  interface HTMLElementTagNameMap {
    's-capability-map': SCapabilityMap;
  }
}
