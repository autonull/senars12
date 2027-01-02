import type { FacultyStatus, FocusStatus, NlStatus } from '@senars/protocol/index';
import { html, nothing, type TemplateResult } from 'lit';
import { customElement, state } from 'lit/decorators.js';
import { $facultyStatus, $focusStatus, $nlStatus } from '../../../core/index';
import { SystemsPanelBase, type SystemsStatusRequestType } from './base';

@customElement('s-focus-panel')
export class SFocusPanel extends SystemsPanelBase {
  protected requestType: SystemsStatusRequestType = 'focus.status';
  protected heading = 'Focus';

  protected override renderBody(): TemplateResult {
    const status: FocusStatus | null = $focusStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('focus')}`;
    if (!status.availability.available) {
      return this.renderUnavailable(status.availability, 'Focus inspection unavailable');
    }
    const library = [
      ['Belief seeding', status.beliefSeeding],
      ['Episode schemas', status.episodeSchemas],
    ] as const;
    const unattached = [
      ['Scheduler', status.scheduler],
      ['Tree', status.tree],
      ['Meta-focus', status.metaFocus],
      ['NAL A/B', status.nalAb],
      ['Schema store', status.schemaStore],
    ] as const;
    return html`
      ${this.renderHead(`${status.bag.items.length} focus item(s) · ${status.games.attached.length} game(s)`)}
      <div class="body">
        <section aria-label="Focus bag">
          <h4>Focus bag</h4>
          ${status.bag.availability.available
            ? html`<span class="muted" data-action="focus-bag-summary">capacity ${status.bag.capacity ?? '—'} · total weight ${status.bag.totalWeight.toFixed(3)}</span>
                ${status.bag.items.length
                  ? html`<div class="scroll">
                      <table>
                        <tr><th>Focus</th><th>Weight</th><th>Tasks</th><th>Memory</th></tr>
                        ${status.bag.items.map(
                          (item) => html`<tr data-action="focus-bag-row" data-focus-id=${item.id}>
                            <td>${item.id}</td>
                            <td>${item.weight.toFixed(3)}</td>
                            <td>${item.tasks}</td>
                            <td>${item.memory}</td>
                          </tr>`
                        )}
                      </table>
                    </div>`
                  : html`<span class="muted">No focus items in the bag yet.</span>`}`
            : html`<span class="muted" data-action="focus-bag-reason">${status.bag.availability.reason ?? 'Unavailable.'}</span>`}
        </section>
        <section aria-label="Game focus">
          <h4>Game focus</h4>
          ${status.games.availability.available
            ? html`<span class="muted" data-action="focus-games">attached: ${status.games.attached.join(', ') || 'none'}</span>
                <span class="muted" data-action="focus-self-meta">self meta-game: ${status.games.selfMetaGame.available ? 'available' : status.games.selfMetaGame.reason ?? 'unavailable'}</span>`
            : html`<span class="muted" data-action="focus-games-reason">${status.games.availability.reason ?? 'Unavailable.'}</span>`}
        </section>
        <section aria-label="Unattached focus components">
          <h4>Unattached components</h4>
          <div class="list">
            ${unattached.map(
              ([label, availability]) => html`<div class="row-card" data-action="focus-component-row" data-component=${label.toLowerCase().replace(/\s+/g, '-')}>
                <div class="row">
                  <strong>${label}</strong>
                  <span class="pill ${availability.available ? 'on' : 'unavailable'}">${availability.available ? 'available' : 'unavailable'}</span>
                </div>
                ${availability.reason ? html`<span class="muted">${availability.reason}</span>` : nothing}
              </div>`
            )}
          </div>
        </section>
        <section aria-label="Focus library functions">
          <h4>Library functions</h4>
          <div class="list">
            ${library.map(
              ([label, availability]) => html`<div class="row-card" data-action="focus-library-row" data-component=${label.toLowerCase().replace(/\s+/g, '-')}>
                <div class="row">
                  <strong>${label}</strong>
                  <span class="pill ${availability.available ? 'on' : 'unavailable'}">${availability.available ? 'available' : 'unavailable'}</span>
                </div>
                ${availability.reason ? html`<span class="muted">${availability.reason}</span>` : nothing}
              </div>`
            )}
          </div>
        </section>
      </div>`;
  }
}

@customElement('s-faculty-panel')
export class SFacultyPanel extends SystemsPanelBase {
  protected requestType: SystemsStatusRequestType = 'faculty.status';
  protected heading = 'Faculties';
  @state() private category = 'all';

  protected override renderBody(): TemplateResult {
    const status: FacultyStatus | null = $facultyStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('faculty')}`;
    if (!status.availability.available) {
      return this.renderUnavailable(status.availability, 'Faculty catalog unavailable');
    }
    const categories = [...new Set(status.items.map((item) => item.category))].sort();
    const items =
      this.category === 'all'
        ? status.items
        : status.items.filter((item) => item.category === this.category);
    return html`
      ${this.renderHead(`${status.items.length} faculty spec(s) · engine ${status.engine.available ? 'attached' : 'not attached'}`)}
      <div class="body">
        <section aria-label="Faculty engine availability">
          <span class="muted" data-action="faculty-engine-reason">${status.engine.available ? 'Live FacultyEngine attached.' : status.engine.reason ?? 'No live FacultyEngine attached.'}</span>
        </section>
        <section aria-label="Faculty catalog">
          <div class="row">
            <label>Category
              <select data-filter="faculty-category" aria-label="Faculty category" @change=${(event: Event) => (this.category = (event.target as HTMLSelectElement).value)}>
                <option value="all" ?selected=${this.category === 'all'}>all</option>
                ${categories.map((category) => html`<option value=${category} ?selected=${this.category === category}>${category}</option>`)}
              </select>
            </label>
          </div>
          <div class="list">
            ${items.map(
              (item) => html`<div class="row-card" data-action="faculty-row" data-faculty=${item.name} data-category=${item.category}>
                <div class="row">
                  <strong>${item.name}</strong>
                  <span class="pill ${item.enabled ? 'on' : 'unavailable'}">${item.enabled ? 'enabled' : 'disabled'}</span>
                  <span class="pill">${item.category}</span>
                  <span class="muted">priority ${item.priority} · budget ${item.budgetCost} · timeout ${item.timeoutMs}ms</span>
                </div>
                <span class="muted">${item.description}</span>
                <span class="muted">oracle: ${item.oracleOperation} · fallback ${item.hasFallback ? 'available' : 'none'}${item.retry ? ` · retry ${item.retry.attempts}×${item.retry.backoffMs}ms` : ''}</span>
              </div>`
            )}
          </div>
        </section>
      </div>`;
  }
}

@customElement('s-nl-panel')
export class SNlPanel extends SystemsPanelBase {
  protected requestType: SystemsStatusRequestType = 'nl.status';
  protected heading = 'Natural Language';

  protected override renderBody(): TemplateResult {
    const status: NlStatus | null = $nlStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('NL')}`;
    if (!status.availability.available) {
      return this.renderUnavailable(status.availability, 'NL inspection unavailable');
    }
    return html`
      ${this.renderHead(`${status.components.length} pipeline component(s)`)}
      <div class="body">
        <section aria-label="Formalizer availability">
          <h4>Formalizer</h4>
          ${status.formalizer.availability.available
            ? html`<div class="row">
                <span class="pill on">available</span>
                <span class="muted" data-action="nl-formalizer-kind">${status.formalizer.kind ?? 'unknown formalizer'}</span>
                <span class="muted" data-action="nl-formalizer-lm">LM ${status.formalizer.lmAvailable ? 'available' : 'not available'}</span>
              </div>`
            : html`<span class="muted" data-action="nl-formalizer-reason">${status.formalizer.availability.reason ?? 'Unavailable.'}</span>`}
        </section>
        <section aria-label="NL pipeline components">
          <h4>Pipeline components</h4>
          <div class="list">
            ${status.components.map(
              (component) => html`<div class="row-card" data-action="nl-component-row" data-component=${component.id}>
                <div class="row">
                  <strong>${component.name}</strong>
                  <span class="pill ${component.availability.available ? 'on' : 'unavailable'}">${component.availability.available ? 'available' : 'unavailable'}</span>
                </div>
                <span class="muted">${component.description}</span>
                ${component.availability.reason ? html`<span class="muted">${component.availability.reason}</span>` : nothing}
              </div>`
            )}
          </div>
        </section>
      </div>`;
  }
}
