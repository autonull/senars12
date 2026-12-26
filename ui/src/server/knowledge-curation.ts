import type { KnowledgeAction, KnowledgeAuditEntry } from '@senars/protocol/index';
import { generateId } from '@senars/util/id';
import type { NarLike } from './server-utils';

export interface KnowledgeCurationOps {
  act(
    term: string,
    action: KnowledgeAction,
    params?: { frequency?: number; confidence?: number }
  ): Promise<KnowledgeAuditEntry>;
  audit(): Promise<KnowledgeAuditEntry[]>;
  undo(id: string): Promise<{ ok: boolean; detail?: string }>;
  redo(id: string): Promise<{ ok: boolean; detail?: string }>;
}

type Truth = { f: number; c: number };

/** Audited claim actions over the existing NAR belief/retract/revise surface (§5.3, F5). */
export function createKnowledgeCuration(nar: () => NarLike | undefined): KnowledgeCurationOps {
  const entries: KnowledgeAuditEntry[] = [];
  const beforeSnapshots = new Map<string, Truth | undefined>();
  const afterSnapshots = new Map<string, Truth | undefined>();

  const currentTruth = (term: string): Truth | undefined =>
    nar()?.getBeliefs?.().find((b) => b.term.toString() === term)?.truth;

  const record = (
    term: string,
    action: KnowledgeAction,
    ok: boolean,
    undoable: boolean,
    detail?: string,
    snapshot?: Truth
  ): KnowledgeAuditEntry => {
    const entry: KnowledgeAuditEntry = {
      id: generateId('cur'),
      at: Date.now(),
      term,
      action,
      ok,
      undoable,
      undone: false,
      detail,
    };
    if (undoable) {
      beforeSnapshots.set(entry.id, snapshot);
      afterSnapshots.set(entry.id, currentTruth(term));
    }
    entries.push(entry);
    if (entries.length > 200) entries.shift();
    return entry;
  };

  return {
    async act(term, action, params = {}) {
      const engine = nar();
      if (!engine) return record(term, action, false, false, 'No NAR engine available');
      const before = currentTruth(term);
      try {
        switch (action) {
          case 'ask':
            await engine.question?.(term);
            return record(term, action, true, false);
          case 'revise': {
            const truth: Truth = { f: params.frequency ?? 0.5, c: params.confidence ?? 0.9 };
            if (engine.revise) await engine.revise(term, truth);
            else await engine.believe?.(term, truth);
            return record(term, action, true, true, undefined, before);
          }
          case 'retract': {
            const removed = engine.retract?.(term) ?? false;
            return record(
              term, action, removed, removed,
              removed ? undefined : 'Belief not found',
              removed ? before : undefined
            );
          }
          case 'promote': {
            const truth: Truth = { f: params.frequency ?? 1, c: params.confidence ?? 0.9 };
            await engine.believe?.(term, truth);
            return record(term, action, true, true, undefined, before);
          }
        }
      } catch (error) {
        return record(term, action, false, false, error instanceof Error ? error.message : String(error));
      }
    },
    async audit() {
      return entries.map((entry) => ({ ...entry }));
    },
    async undo(id) {
      const entry = entries.find((e) => e.id === id);
      if (!entry) return { ok: false, detail: `Unknown audit entry '${id}'` };
      if (entry.undone) return { ok: false, detail: 'Already undone' };
      if (!entry.undoable) return { ok: false, detail: 'Action is not undoable' };
      const engine = nar();
      if (!engine) return { ok: false, detail: 'No NAR engine available' };
      const before = beforeSnapshots.get(id);
      try {
        await applyTruth(engine, entry.term, before);
        entry.undone = true;
        return { ok: true };
      } catch (error) {
        return { ok: false, detail: error instanceof Error ? error.message : String(error) };
      }
    },
    async redo(id) {
      const entry = entries.find((e) => e.id === id);
      if (!entry) return { ok: false, detail: `Unknown audit entry '${id}'` };
      if (!entry.undone) return { ok: false, detail: 'Action is not undone' };
      if (!entry.undoable) return { ok: false, detail: 'Action is not undoable' };
      const engine = nar();
      if (!engine) return { ok: false, detail: 'No NAR engine available' };
      try {
        await applyTruth(engine, entry.term, afterSnapshots.get(id));
        entry.undone = false;
        return { ok: true };
      } catch (error) {
        return { ok: false, detail: error instanceof Error ? error.message : String(error) };
      }
    },
  };
}

async function applyTruth(
  engine: NarLike,
  term: string,
  truth: Truth | undefined
): Promise<void> {
  if (truth) {
    if (engine.revise) await engine.revise(term, truth);
    else await engine.believe?.(term, truth);
  } else {
    engine.retract?.(term);
  }
}
