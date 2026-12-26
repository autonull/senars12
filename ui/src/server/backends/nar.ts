import type { Agent } from '@senars/core';
import type {
  AgentActivityEntry,
  AgentBackend,
  AgentCapabilities,
  AgentKnowledgeOps,
  AgentStatus,
  KnowledgeClaimFrame,
  KnowledgeContradictionFrame,
} from '@senars/protocol/index';
import { createKnowledgeCuration } from '../knowledge-curation';
import type { NarLike, RevisionEntry } from '../server-utils';

const negate = (term: string): string =>
  term.startsWith('(--,') && term.endsWith(')') ? term.slice(4, -1) : `(--,${term})`;

/** Deterministic claim/contradiction projection and audited curation over NAR beliefs. */
export function createNarKnowledgeOps(
  nar: () => NarLike | undefined,
  curation = createKnowledgeCuration(nar)
): AgentKnowledgeOps {
  const beliefs = (): { term: string; f: number; c: number }[] =>
    (nar()?.getBeliefs?.() ?? []).map((b) => ({
      term: b.term.toString(),
      f: b.truth.f,
      c: b.truth.c,
    })).sort((a, b) => a.term.localeCompare(b.term));

  const contradictions = async (): Promise<KnowledgeContradictionFrame[]> => {
    const list = beliefs();
    const byTerm = new Map<string, typeof list>();
    for (const belief of list) {
      const group = byTerm.get(belief.term) ?? [];
      group.push(belief);
      byTerm.set(belief.term, group);
    }
    const found: KnowledgeContradictionFrame[] = [];
    const seen = new Set<string>();
    for (const [term, group] of byTerm) {
      const low = group.some((b) => b.f < 0.5);
      const high = group.some((b) => b.f > 0.5);
      if (low && high) {
        seen.add(term);
        found.push({ term, claims: [term], reason: 'Conflicting truth values' });
      }
      const opposite = negate(term);
      if (byTerm.has(opposite) && !seen.has(term) && !seen.has(opposite)) {
        seen.add(term);
        seen.add(opposite);
        found.push({ term, claims: [term, opposite], reason: 'Negated claim present' });
      }
    }
    return found.sort((a, b) => a.term.localeCompare(b.term));
  };

  return {
    contradictions,
    claim: async (term: string): Promise<KnowledgeClaimFrame | undefined> => {
      const list = beliefs();
      const match = list.find((b) => b.term === term);
      if (!match) return undefined;
      const history: RevisionEntry[] = nar()?.getRevisionHistory?.(term) ?? [];
      const sources = history.filter((h) => h.source === 'input').map((h) => h.stampId);
      const derivations = history
        .filter((h) => h.source !== 'input')
        .map((h) => `${h.source}:${h.stampId}`);
      const parts = term.split(/-->/);
      const related = list
        .filter((b) => b.term !== term && parts.some((part) => part.trim() && b.term.includes(part.trim())))
        .slice(0, 10)
        .map((b) => b.term);
      const conflicts = await contradictions();
      return {
        term,
        truth: { f: match.f, c: match.c },
        evidenceCount: history.length || 1,
        sources,
        derivations,
        related,
        contradictions: conflicts
          .filter((c) => c.claims.includes(term))
          .flatMap((c) => c.claims.filter((other) => other !== term)),
      };
    },
  };
}

export function createNarBackend(
  agent: Agent,
  nar: () => NarLike | undefined
): AgentBackend {
  const supports = agent.capabilities().supports;
  const capabilities: AgentCapabilities = {
    engine: 'nar',
    supports: {
      ...supports,
      projection: true,
      control: true,
      runs: true,
      approvals: true,
      adaptiveStatus: false,
      sessions: false,
      components: false,
      memory: false,
      context: false,
      knowledge: true,
      channels: false,
    },
  };
  const entries: AgentActivityEntry[] = [];
  const onEvent = (event: { type?: string }): void => {
    entries.push({
      id: `nar-${entries.length + 1}`,
      at: Date.now(),
      kind: event.type === 'error' ? 'error' : 'status',
      message: event.type ?? 'event',
    });
    if (entries.length > 100) entries.shift();
  };
  const curation = createKnowledgeCuration(nar);
  const unsubscribe = agent.on('*', onEvent);

  return {
    id: 'nar',
    name: 'SeNARS NAR',
    capabilities,
    status(): AgentStatus {
      const client = nar()?.getLMClient?.();
      return {
        id: 'nar',
        name: 'SeNARS NAR',
        engine: 'nar',
        capabilities,
        state: nar()?.getControlState?.() === 'paused' ? 'waiting' : 'idle',
        model: { provider: client?.provider, model: client?.model },
        pendingInput: [],
      };
    },
    activity(limit = 50): AgentActivityEntry[] {
      return entries.slice(-limit).reverse();
    },
    pendingInput(): string[] {
      return [];
    },
    knowledge(): AgentKnowledgeOps {
      return createNarKnowledgeOps(nar, curation);
    },
    dispose(): void {
      unsubscribe();
    },
  };
}
