import { afterEach, describe, expect, it } from 'vitest';
import '../../src/client/components/overlays/telemetry';
import { eventBus } from '../../src/client/core/events';
import { overlayDescriptor } from '../../src/client/core/overlay-registry';
import { telemetryOverlay } from '../../src/client/spacegraph/adapter-3d';

afterEach(() => {
  document.body.innerHTML = '';
});

const query = <T extends Element>(root: ParentNode | null | undefined, selector: string): T => {
  const found = root?.querySelector(selector);
  if (!found) throw new Error(`missing ${selector}`);
  return found as T;
};

describe('telemetry overlay (0.4)', () => {
  it('registers an Advanced (palette-hidden) telemetry overlay', () => {
    expect(overlayDescriptor('telemetry')).toMatchObject({
      id: 'telemetry',
      title: 'Telemetry',
      tag: 's-telemetry',
      capability: 'reasoning',
      hiddenInPalette: true,
    });
  });

  it('hosts the full telemetry panel', async () => {
    const el = document.createElement('s-telemetry');
    document.body.appendChild(el);
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('telemetry-panel')).toBeTruthy();
  });

  it('closes through the overlay host', async () => {
    const el = document.createElement('s-telemetry');
    document.body.appendChild(el);
    await el.updateComplete;

    const closed: string[] = [];
    const unsubscribe = eventBus.on('overlay:close', ({ id }) => id && closed.push(id));
    const header = query(el.shadowRoot, 'overlay-header');
    query<HTMLButtonElement>(header.shadowRoot, '.close').click();
    unsubscribe();

    expect(closed).toEqual(['telemetry']);
  });
});

describe('optional telemetry overlay (P8.3)', () => {
  it('builds ChartNode/MeterNode/ProcessNode with FlowEdge only when enabled', () => {
    const overlay = telemetryOverlay({
      derivationRate: 2.5,
      budgetPressure: 0.7,
      attentionFlow: 1.2,
      runActive: true,
    });
    expect(overlay.nodes.map((node) => node.type)).toEqual([
      'ChartNode',
      'MeterNode',
      'ProcessNode',
    ]);
    expect(overlay.nodes[2]?.label).toContain('active');
    expect(overlay.edges.every((edge) => edge.type === 'FlowEdge')).toBe(true);
    expect(overlay.unsupported).toEqual(['flow.enable']);
  });

  it('reports unsupported channels non-fatally for renderers without flow support', () => {
    const overlay = telemetryOverlay(
      { derivationRate: 0, budgetPressure: 0, attentionFlow: 0, runActive: false },
      'notebook'
    );
    expect(overlay.nodes.length).toBe(3);
    expect(overlay.unsupported).toContain('flow.enable');
  });
});
