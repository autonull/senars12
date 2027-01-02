import { assertDefined } from '@senars/util/assert';
import { minBy } from '@senars/util/collections';
import { Map as ImmMap, Set as ImmSet } from 'immutable';
import { atomKey } from '../core/hash';
import type { MeTTaAtom } from '../types/ast';

interface EClass {
  readonly id: number;
  readonly nodes: ImmSet<MeTTaAtom>;
  readonly children: ImmMap<string, number>;
}

export interface RewriteRule {
  name: string;
  match: (atom: MeTTaAtom) => MeTTaAtom | null;
}

/**
 * Test-scoped bounded saturation harness for D17 budget tests. Not exported
 * from the package root or wired into the runtime rewrite pipeline.
 */
/** D17: bounded saturation defaults. */
const EGRAPH_SATURATE_MAX_STEPS = 1000;
const EGRAPH_SATURATE_MAX_NODES = 10_000;

export class EGraph {
  private eclasses: ImmMap<number, EClass> = ImmMap();
  private hashCons: ImmMap<string, number> = ImmMap();
  private nextIdCounter = 0;

  add(atom: MeTTaAtom): number {
    const key = atomKey(atom);
    const existing = this.hashCons.get(key);

    if (existing !== undefined) {
      return existing;
    }

    const id = this.nextId();
    const eclass: EClass = {
      id,
      nodes: ImmSet([atom]),
      children: ImmMap(),
    };

    this.eclasses = this.eclasses.set(id, eclass);
    this.hashCons = this.hashCons.set(key, id);

    return id;
  }

  saturate(rules: readonly RewriteRule[], budget?: { maxSteps?: number; maxNodes?: number }): void {
    // D17: bounded saturation — pathological rule sets cannot run away.
    const maxSteps = budget?.maxSteps ?? EGRAPH_SATURATE_MAX_STEPS;
    const maxNodes = budget?.maxNodes ?? EGRAPH_SATURATE_MAX_NODES;
    let steps = 0;
    let changed = true;
    while (changed && steps < maxSteps && this.eclasses.size < maxNodes) {
      changed = false;
      steps++;
      for (const rule of rules) {
        if (this.applyRule(rule)) {
          changed = true;
        }
      }
    }
  }

  extract(root: number, costFn: (atom: MeTTaAtom) => number): MeTTaAtom {
    const best = assertDefined(this.eclasses.get(root), `EClass ${root} not found`);
    return assertDefined(minBy([...best.nodes], costFn), `EClass ${root} is empty`);
  }

  private applyRule(rule: RewriteRule): boolean {
    let changed = false;
    for (const [_key, id] of this.hashCons) {
      const eclass = this.eclasses.get(id);
      if (!eclass) continue;

      for (const atom of eclass.nodes) {
        const replacement = rule.match(atom);
        if (!replacement) continue;

        const repKey = atomKey(replacement);
        if (!this.hashCons.has(repKey)) {
          this.eclasses = this.eclasses.set(id, {
            ...eclass,
            nodes: eclass.nodes.add(replacement),
          });
          this.hashCons = this.hashCons.set(repKey, id);
          changed = true;
        }
      }
    }
    return changed;
  }

  private nextId(): number {
    const id = this.nextIdCounter;
    this.nextIdCounter++;
    return id;
  }
}
