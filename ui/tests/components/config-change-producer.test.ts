import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { initConfigChangeProducer } from '../../src/client/core/config-change-producer';
import {
  $config,
  $configChanges,
  $workspaceGraph,
  clearConfigChanges,
} from '../../src/client/core/store';

describe('config-change producer', () => {
  beforeAll(() => {
    initConfigChangeProducer();
  });

  beforeEach(() => {
    clearConfigChanges();
  });

  it('records an adjustment in $configChanges without mirroring it into the live graph', () => {
    const before = $config.get();
    const density = before.density === 'compact' ? 'comfortable' : 'compact';
    $config.set({ ...before, density });

    expect($configChanges.get()).toHaveLength(1);
    expect($configChanges.get()[0]).toMatchObject({
      kind: 'config-change',
      role: 'system',
      data: { from: 'density', before: before.density, after: density },
    });
    expect(
      [...$workspaceGraph.get().blocks.values()].some((block) => block.kind === 'config-change')
    ).toBe(false);
  });

  it('formats object-valued keys as JSON, never [object Object]', () => {
    const before = $config.get();
    $config.set({ ...before, provider: { ...before.provider, temperature: 0.9 } });

    expect($configChanges.get()).toHaveLength(1);
    const [change] = $configChanges.get();
    expect(change.text).not.toContain('[object Object]');
    expect(change.data?.before).not.toContain('[object Object]');
    expect(JSON.parse(change.data?.after ?? '{}')).toMatchObject({ temperature: 0.9 });
  });

  it('skips deep-equal object values (fresh identities from a server snapshot)', () => {
    const before = $config.get();
    $config.set({ ...before, provider: { ...before.provider } });

    expect($configChanges.get()).toHaveLength(0);
  });

  it('keeps the durable trail across a graph replacement, as syncWorkspaceGraph performs', () => {
    const before = $config.get();
    $config.set({ ...before, showMinimap: !before.showMinimap });
    const recorded = $configChanges.get();
    expect(recorded).toHaveLength(1);

    $workspaceGraph.set({ ...$workspaceGraph.get() });
    expect($configChanges.get()).toBe(recorded);
  });
});
