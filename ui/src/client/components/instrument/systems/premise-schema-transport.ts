import type { PremiseStatus, SchemaStatus, TransportStatus } from '@senars/protocol/index';
import { html, nothing, type TemplateResult } from 'lit';
import { customElement } from 'lit/decorators.js';
import { $premiseStatus, $schemaStatus, $transportStatus } from '../../../core/index';
import { SystemsPanelBase, type SystemsStatusRequestType } from './base';

@customElement('s-premise-panel')
export class SPremisePanel extends SystemsPanelBase {
  protected requestType: SystemsStatusRequestType = 'premise.status';
  protected heading = 'Premise Strategies';

  protected override renderBody(): TemplateResult {
    const status: PremiseStatus | null = $premiseStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('premise')}`;
    if (!status.availability.available) {
      return this.renderUnavailable(status.availability, 'Premise inspection unavailable');
    }
    const strategies = [
      ['Term link', status.termLink],
      ['Prolog resolution', status.prologResolution],
      ['Selection', status.selection],
    ] as const;
    return html`
      ${this.renderHead(`${status.primitives.length} primitive(s) · ${status.sources.length} sources · ${status.scorers.length} scorers`)}
      <div class="body">
        <section aria-label="Premise primitives">
          <h4>Primitive strategies</h4>
          <div class="scroll">
            <table>
              <tr><th>Name</th><th>Description</th><th>Sample</th><th>Limit</th><th>Filters</th></tr>
              ${status.primitives.map(
                (primitive) => html`<tr data-action="premise-primitive-row" data-primitive=${primitive.name}>
                  <td>${primitive.name}</td>
                  <td>${primitive.description}</td>
                  <td>${primitive.sampleSize}</td>
                  <td>${primitive.limit}</td>
                  <td>${primitive.filters.map((filter) => (typeof filter === 'string' ? filter : `highConfidence:${filter.highConfidence}`)).join(', ') || '—'}</td>
                </tr>`
              )}
            </table>
          </div>
        </section>
        <section aria-label="Premise pipeline vocabulary">
          <h4>Sources, scorers &amp; filters</h4>
          <span class="muted" data-action="premise-sources">sources: ${status.sources.join(', ')}</span>
          <span class="muted" data-action="premise-scorers">scorers: ${status.scorers.join(', ')}</span>
          <span class="muted" data-action="premise-filters">filters: ${status.filters.join(', ')}</span>
        </section>
        <section aria-label="Premise strategy modules">
          <h4>Strategy modules</h4>
          <div class="list">
            ${strategies.map(
              ([label, availability]) => html`<div class="row-card" data-action="premise-module-row" data-module=${label.toLowerCase().replace(/\s+/g, '-')}>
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

@customElement('s-schema-panel')
export class SSchemaPanel extends SystemsPanelBase {
  protected requestType: SystemsStatusRequestType = 'schema.status';
  protected heading = 'Schema Contracts';

  protected override renderBody(): TemplateResult {
    const status: SchemaStatus | null = $schemaStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('schema')}`;
    if (!status.availability.available) {
      return this.renderUnavailable(status.availability, 'Schema catalog unavailable');
    }
    return html`
      ${this.renderHead(`${status.contracts.length} schema contract(s)`)}
      <div class="body">
        <section aria-label="Schema contracts">
          <div class="list">
            ${status.contracts.map(
              (contract) => html`<div class="row-card" data-action="schema-contract-row" data-schema=${contract.id}>
                <div class="row">
                  <strong>${contract.name}</strong>
                  <span class="pill ${contract.availability.available ? 'on' : 'unavailable'}">${contract.availability.available ? 'available' : 'unavailable'}</span>
                  <span class="muted">${contract.id}</span>
                </div>
                <span class="muted">${contract.description}</span>
                <span class="muted">source: ${contract.source}</span>
              </div>`
            )}
          </div>
        </section>
      </div>`;
  }
}

@customElement('s-transport-panel')
export class STransportPanel extends SystemsPanelBase {
  protected requestType: SystemsStatusRequestType = 'transport.status';
  protected heading = 'Transports';

  protected override renderBody(): TemplateResult {
    const status: TransportStatus | null = $transportStatus.get();
    if (!status) return html`${this.renderHead('not loaded')}${this.renderPending('transport')}`;
    if (!status.availability.available) {
      return this.renderUnavailable(status.availability, 'Transport inspection unavailable');
    }
    const available = status.channels.filter((channel) => channel.availability.available).length;
    return html`
      ${this.renderHead(`${available}/${status.channels.length} channel(s) available`)}
      <div class="body">
        <section aria-label="Transport channels">
          <div class="list">
            ${status.channels.map(
              (channel) => html`<div class="row-card" data-action="transport-channel-row" data-channel=${channel.id}>
                <div class="row">
                  <strong>${channel.name}</strong>
                  <span class="pill ${channel.availability.available ? 'on' : 'unavailable'}">${channel.availability.available ? 'available' : 'unavailable'}</span>
                  <span class="muted">${channel.id}</span>
                </div>
                <span class="muted">${channel.description}</span>
                ${channel.availability.reason ? html`<span class="muted">${channel.availability.reason}</span>` : nothing}
              </div>`
            )}
          </div>
        </section>
      </div>`;
  }
}
