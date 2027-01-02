import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/components/studio/capability-map';
import {
  CAPABILITY_STATUSES,
  capabilityMap,
  filterCapabilityEntries,
  isCapabilityStatus,
} from '../../src/client/core/capability-map';

const mount = async () => {
  const host = document.createElement('div');
  document.body.appendChild(host);
  const el = document.createElement('s-capability-map') as HTMLElement & {
    updateComplete: Promise<boolean>;
    surfaceApi?: () => Record<string, (...args: unknown[]) => unknown>;
  };
  host.appendChild(el);
  await el.updateComplete;
  return { host, el };
};

const setFilter = async (el: HTMLElement, selector: string, value: string) => {
  const node = el.shadowRoot?.querySelector(selector) as HTMLSelectElement | HTMLInputElement | null;
  if (!node) throw new Error(`missing ${selector}`);
  node.value = value;
  node.dispatchEvent(new Event('input', { bubbles: true }));
  node.dispatchEvent(new Event('change', { bubbles: true }));
  await (el as unknown as { updateComplete: Promise<boolean> }).updateComplete;
};

describe('P1 capability map surface and generated product map', () => {
  beforeEach(() => {
    document.body.innerHTML = '';
  });
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('gives every capability, faculty, oracle operation and slash command an honest status + availability', () => {
    expect(capabilityMap.generatedBy).toContain('capability-map.ts');
    expect(capabilityMap.entries.length).toBeGreaterThan(100);
    expect(capabilityMap.faculties.length).toBeGreaterThan(10);
    expect(capabilityMap.oracleOperations.length).toBeGreaterThan(20);
    expect(capabilityMap.slashCommands.length).toBeGreaterThan(20);
    for (const entry of capabilityMap.entries) {
      expect(isCapabilityStatus(entry.status), entry.id).toBe(true);
      expect(typeof entry.availability.available).toBe('boolean');
      if (!entry.availability.available) expect(entry.availability.reason, entry.id).toBeTruthy();
      expect(Array.isArray(entry.tests)).toBe(true);
      expect(Array.isArray(entry.sources)).toBe(true);
    }
    for (const faculty of capabilityMap.faculties) {
      expect(isCapabilityStatus(faculty.status), faculty.id).toBe(true);
      expect(typeof faculty.availability.available).toBe('boolean');
    }
    for (const operation of capabilityMap.oracleOperations) {
      expect(isCapabilityStatus(operation.status), operation.id).toBe(true);
      expect(typeof operation.availability.available).toBe('boolean');
    }
    for (const slash of capabilityMap.slashCommands) {
      expect(isCapabilityStatus(slash.status), slash.command).toBe(true);
      expect(typeof slash.availability.available).toBe('boolean');
      if (!slash.availability.available) expect(slash.availability.reason, slash.command).toBeTruthy();
    }
    const total = CAPABILITY_STATUSES.reduce((sum, status) => sum + capabilityMap.summary[status], 0);
    expect(total).toBe(capabilityMap.entries.length);
    expect(capabilityMap.entries.find((entry) => entry.id === 'oracle.engine.z3')?.status).toBe('UI-wired');
    expect(capabilityMap.entries.find((entry) => entry.id === 'game.snake')?.status).toBe('UI-wired');
    expect(capabilityMap.entries.find((entry) => entry.id === 'game.conversation')?.status).toBe('UI-wired');
    expect(capabilityMap.entries.find((entry) => entry.id === 'game.metagame')?.status).toBe('UI-wired');
    expect(capabilityMap.entries.find((entry) => entry.id === 'oracle.engine.custom')?.status).toBe('UI-wired');
    expect(capabilityMap.entries.find((entry) => entry.id === 'faculty.evaluation')?.status).toBe('UI-wired');
    expect(capabilityMap.entries.find((entry) => entry.id === 'nl.classifier')?.status).toBe('UI-wired');
    expect(capabilityMap.entries.find((entry) => entry.id === 'premise.selection')?.status).toBe('UI-wired');
    expect(capabilityMap.entries.find((entry) => entry.id === 'schema.task')?.status).toBe('UI-wired');
    expect(capabilityMap.entries.find((entry) => entry.id === 'oracle.retrieval.query')?.status).toBe('UI-wired');
    expect(capabilityMap.entries.find((entry) => entry.id === 'transport.http')?.status).toBe('UI-wired');
    expect(capabilityMap.entries.find((entry) => entry.id === 'transport.ws')?.status).toBe('UI-wired');
    expect(capabilityMap.entries.find((entry) => entry.id === 'transport.cli')?.status).toBe('UI-wired');
    expect(capabilityMap.entries.find((entry) => entry.id === 'transport.irc')?.status).toBe('UI-wired');
    expect(capabilityMap.entries.find((entry) => entry.id === 'transport.mcp')?.status).toBe('UI-wired');
    expect(capabilityMap.entries.find((entry) => entry.id === 'transport.stdio')?.status).toBe('UI-wired');
    expect(capabilityMap.entries.find((entry) => entry.id === 'analyzer.constants')?.status).toBe('CLI-only');
  });

  it('filters generated entries by category, status and query', () => {
    const cli = filterCapabilityEntries(capabilityMap.entries, { status: 'CLI-only' });
    expect(cli.length).toBeGreaterThan(0);
    expect(cli.every((entry) => entry.status === 'CLI-only')).toBe(true);
    const games = filterCapabilityEntries(capabilityMap.entries, { category: 'games' });
    expect(games.every((entry) => entry.category === 'games')).toBe(true);
    expect(filterCapabilityEntries(capabilityMap.entries, { query: 'engine.z3' }).some((entry) => entry.id === 'oracle.engine.z3')).toBe(true);
  });

  it('renders filters, rows, detail and slash parity in the DOM', async () => {
    const { host, el } = await mount();
    const root = el.shadowRoot!;
    expect(root.querySelector('[data-summary="UI-wired"]')?.textContent).toContain('UI-wired:');
    expect(root.querySelectorAll('[data-capability-row]').length).toBe(capabilityMap.entries.length);
    expect(root.querySelector('[data-slash-command="/drives"]')?.getAttribute('data-status')).toBe('UI-wired');
    expect(root.querySelector('[data-slash-command="/rl-status"]')?.getAttribute('data-status')).toBe('UI-wired');

    await setFilter(el, '[data-filter="status"]', 'CLI-only');
    const rows = [...root.querySelectorAll<HTMLElement>('[data-capability-row]')];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.getAttribute('data-status') === 'CLI-only')).toBe(true);

    await setFilter(el, '[data-filter="category"]', 'games');
    await setFilter(el, '[data-filter="status"]', 'all');
    const gameRows = [...root.querySelectorAll<HTMLElement>('[data-capability-row]')];
    expect(gameRows.every((row) => row.getAttribute('data-capability-row')?.startsWith('game.'))).toBe(true);

    await setFilter(el, '[data-filter="category"]', 'all');
    await setFilter(el, '[data-filter="query"]', 'oracle.engine.z3');
    const searchRow = root.querySelector<HTMLButtonElement>('[data-capability-row="oracle.engine.z3"]');
    expect(searchRow).toBeTruthy();
    searchRow?.click();
    await el.updateComplete;
    expect(root.querySelector('[data-action="capability-detail"]')?.textContent).toContain('oracle.engine.z3');
    expect(root.querySelector('[data-oracle-operation="engine.z3"]')).toBeTruthy();
    host.remove();
  });
});
