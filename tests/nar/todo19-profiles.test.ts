import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { BuilderError, NARBuilder, resolveProfile } from '@senars/agent/builder';
import { createParameterTable, ParameterScopeError } from '@senars/config/parameter-table';
import { runNalAB } from '@senars/focus/nal-ab';
import type { Game } from '@senars/game/Game';
import { createGridWorldGame } from '@senars/game/impls/GridWorldGame';
import { createArcadeRegistry, registerReasoningGames } from '@senars/game/registry';
import { trainHead } from '@senars/lm/system-one/train';
import type { ActionProposal, LearningEvent, Reflex } from '@senars/reflex/Reflex';
import { describe, expect, it } from 'vitest';
import { VITEST_TIERS } from '../../scripts/lib/core/gates.js';

/**
 * Bench 46 — Domain Deployment (TODO19 Phase D)
 * device profile skips LM at runtime; two-domain one-process smoke;
 * profile-driven arcade arm; ParameterTable/config roundtrip; P1 NAL A/B.
 */

const scriptedReflex = (action: string): Reflex => ({
  id: 'scripted',
  propose: (): ActionProposal[] => [{ action, value: 0.9, confidence: 0.9, source: 'scripted' }],
  learn: (_e: LearningEvent) => {},
});

describe('Bench 46 — Domain Deployment', () => {
  it('device profile: no LM subsystem, NAR builds without importing LM heads', async () => {
    expect(resolveProfile('device').tier).toBe(0);
    const wired = await NARBuilder.fromProfile('device').build();
    expect(wired.describe().subsystems).not.toContain('lm');
    expect(wired.describe().subsystems).not.toContain('systemOne');
    await wired.agent.stop();
  });

  it('P7 — device head: sandboxed WASM bundle loads through the builder, digest-pinned', async () => {
    const dim = 8;
    const rows = Array.from({ length: 8 }, (_, i) => {
      const embedding = new Float32Array(dim).map((_, j) => Math.sin(i + j));
      return { embedding, action: 'cycle', target: i % 2 === 0 ? 0.9 : 0.1 };
    });
    const model = trainHead(
      rows,
      { headId: 'reflex_value', rubric: 'reflex_value', axis: 'teleological' },
      { actionFeatureDim: 0, seed: 3 }
    );
    const dir = mkdtempSync(join(tmpdir(), 'device-head-'));
    const { writeHeadBundle, loadHeadBundle } = await import(
      '@senars/lm/system-one/wasi-head-bundle'
    );
    const { wasmPath, modelDigest } = await writeHeadBundle(dir, {
      weights: model.weights,
      bias: model.bias,
    });
    const e = new Float32Array(dim).map((_, j) => Math.sin(2 + j));

    const wired = await NARBuilder.fromProfile('device')
      .withDeviceHead({ wasmPath, modelDigest, dimension: dim })
      .build();
    expect(wired.describe().subsystems).toContain('deviceHead');
    expect(wired.describe().subsystems).not.toContain('lm');
    const head = await loadHeadBundle({ wasmPath, modelDigest, dimension: dim });
    await expect(wired.deviceHead!.evaluate(e)).resolves.toBeCloseTo(await head.evaluate(e), 5);
    await wired.agent.stop();

    const mismatch = NARBuilder.fromProfile('device').withDeviceHead({
      wasmPath,
      modelDigest: 'sha256:' + '0'.repeat(64),
      dimension: dim,
    });
    await expect(mismatch.build()).rejects.toBeInstanceOf(BuilderError);
    // Dimension is bound at call time — a wrong-dimension embedding fails closed.
    const wrongDim = await NARBuilder.fromProfile('device')
      .withDeviceHead({ wasmPath, modelDigest, dimension: dim + 1 })
      .build();
    await expect(wrongDim.deviceHead!.evaluate(e)).rejects.toThrow(/expects 9 inputs/);
    await wrongDim.agent.stop();
  });

  it('two-domain one-process smoke: two profile-driven agents with isolated gates', async () => {
    const a = await NARBuilder.fromProfile('device').build();
    const b = await NARBuilder.fromProfile('device').build();
    expect(a.gates).not.toBe(b.gates);
    a.gates.getActionGate().setAutonomyMode('sandbox-execute');
    expect(b.gates.getActionGate().getAutonomyMode()).toBe('observe-only');
    await Promise.all([a.agent.stop(), b.agent.stop()]);
  });

  it('ParameterTable/config roundtrip: register → set → clamp → persisted values', () => {
    const table = createParameterTable();
    table.register({
      name: 'focusWeight',
      scope: 'game:rps',
      min: 0,
      max: 1,
      value: 0.5,
      owner: 'meta:rps',
    });
    expect(table.set('game:rps', 'focusWeight', 2.5)).toBe(1);
    expect(table.get('game:rps', 'focusWeight')).toBe(1);
    expect(() => table.set('system', 'focusWeight', 0.2)).toThrow(ParameterScopeError);
  });

  it('P1 — same-run NAL A/B: paired rule/no-rule episodes, same seed, veto effect reported', async () => {
    const result = await runNalAB(
      () =>
        createGridWorldGame({
          id: 'nal-ab-grid',
          grid: ['S..', '..G'],
          seed: 5,
        }) as unknown as Game,
      () => scriptedReflex('0'),
      20
    );
    expect(result.vetoesWithoutRules).toBe(0);
    expect(result.vetoesWithRules).toBeGreaterThanOrEqual(0);
    expect(Number.isFinite(result.delta)).toBe(true);
  });

  it('profile-driven arcade arm: reasoning:* playable through the arcade registry', () => {
    const registry = registerReasoningGames(createArcadeRegistry());
    const game = registry.create('reasoning:tool-use', 3);
    expect(
      game.legalActions((game as unknown as { state: () => unknown }).state()).length
    ).toBeGreaterThan(0);
  });

  it('grep-guard — fast lane excludes load-sensitive suites; slow lane collects them', () => {
    const pkg = JSON.parse(readFileSync('package.json', 'utf8')) as {
      scripts: Record<string, string>;
    };
    const unit = pkg.scripts['test:unit'];
    const slow = pkg.scripts['test:load-sensitive'];
    const unitTier = VITEST_TIERS.find((t) => t.name === 'unit');
    // budgetgate-verification is absent: the suite is disabled by its
    // `.too_slow` rename, so no lane collects it; refs:scan's script-entry
    // census guards the slow script against dangling file references.
    for (const suite of [
      'todo16-slo',
      'parity-restoration',
      'bandit-epsilon-greedy',
      'todo17b-failclosed',
    ]) {
      expect(slow).toContain(suite);
      expect(unit).not.toContain(suite);
      expect(unitTier?.include.join(' ')).not.toContain(suite);
    }
  });
});
