import type {
  AgentArtifactOps,
  AgentKnowledgeOps,
  AgentMettaResult,
  AgentShareOps,
  ArtifactFormat,
  ArtifactFrame,
  KnowledgeAuditEntry,
  KnowledgeMettaStatus,
} from '@senars/protocol/index';
import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  createMeTTa,
  defineMeTTaRule,
  evaluateMeTTaExpression,
  evaluateMeTTaExpressionWithTrace,
  formatMeTTaAtom,
} from '@senars/metta';
import { unique } from '@senars/util';
import type { NarLike } from './server-utils';

export const MAX_METTA_ATOMS = 100;
export const METTA_BELIEF_SPACE = 'nar-beliefs';

const beliefAtoms = (nar: () => NarLike | undefined): string[] =>
  unique((nar()?.getBeliefs?.() ?? []).map((b) => b.term.toString())).sort((a, b) =>
    a.localeCompare(b)
  );

const probeMettaRuntime = async (): Promise<KnowledgeMettaStatus['engine']> => {
  try {
    const result = formatMeTTaAtom(await evaluateMeTTaExpression('(+ 1 1)'));
    if (result === '2') return { id: 'engine.metta', provider: '@senars/metta', status: 'available' };
    return {
      id: 'engine.metta',
      provider: '@senars/metta',
      status: 'unavailable',
      reason: `MeTTa probe returned "${result}" instead of "2".`,
    };
  } catch (error) {
    return {
      id: 'engine.metta',
      provider: '@senars/metta',
      status: 'unavailable',
      reason: error instanceof Error ? error.message : String(error),
    };
  }
};

/** Inspect the bounded MeTTa surface: engine health, spaces and operation availability. */
export function createMettaStatus(
  nar: () => NarLike | undefined
): NonNullable<AgentKnowledgeOps['mettaStatus']> {
  return async (): Promise<KnowledgeMettaStatus> => {
    const engine = await probeMettaRuntime();
    const runtimeAvailable = engine.status === 'available';
    const narAttached = nar() !== undefined;
    const spaceAvailability = narAttached
      ? { available: true }
      : { available: false, reason: 'No NAR runtime is attached; the nar-beliefs space is empty.' };
    return {
      availability: runtimeAvailable
        ? { available: true }
        : { available: false, reason: engine.reason ?? 'MeTTa runtime is unavailable.' },
      engine,
      spaces: [
        {
          id: METTA_BELIEF_SPACE,
          source: 'nar-beliefs',
          atomCount: narAttached ? beliefAtoms(nar).length : 0,
          availability: spaceAvailability,
        },
      ],
      operations: [
        { id: 'filter', availability: { available: true } },
        {
          id: 'eval',
          availability: runtimeAvailable
            ? { available: true }
            : { available: false, reason: engine.reason ?? 'MeTTa runtime is unavailable.' },
          stateless: true,
        },
        {
          id: 'define',
          availability: runtimeAvailable
            ? { available: true }
            : { available: false, reason: engine.reason ?? 'MeTTa runtime is unavailable.' },
        },
        {
          id: 'rewrite',
          availability: runtimeAvailable
            ? { available: true }
            : { available: false, reason: engine.reason ?? 'MeTTa runtime is unavailable.' },
          stateless: true,
        },
      ],
      maxAtoms: MAX_METTA_ATOMS,
    };
  };
}

/** Browse NAR beliefs as a MeTTa space and evaluate bounded MeTTa expressions. */
export function createMettaBrowse(nar: () => NarLike | undefined): NonNullable<AgentKnowledgeOps['metta']> {
  const atoms = (): string[] => beliefAtoms(nar).slice(0, MAX_METTA_ATOMS);
  const runtime = createMeTTa();

  return async (query, options = {}): Promise<AgentMettaResult> => {
    const mode = options.mode ?? 'auto';
    const requestedSpace = options.space?.trim() || METTA_BELIEF_SPACE;
    if (requestedSpace !== METTA_BELIEF_SPACE) {
      return {
        query,
        atoms: [],
        error: `Unknown MeTTa space "${requestedSpace}". Available: ${METTA_BELIEF_SPACE}.`,
        mode,
        format: 'error',
        space: requestedSpace,
      };
    }
    const space = atoms();
    const trimmed = query.trim();
    if (!trimmed) {
      return { query: '', atoms: space, mode, format: 'list', space: METTA_BELIEF_SPACE };
    }
    if (mode === 'define') {
      try {
        const rule = defineMeTTaRule(trimmed, runtime);
        return {
          query: trimmed,
          atoms: space,
          result: `Defined ${rule.pattern} -> ${rule.body}`,
          mode: 'define',
          format: 'define',
          space: METTA_BELIEF_SPACE,
          trace: [],
        };
      } catch (error) {
        return {
          query: trimmed,
          atoms: space,
          error: (error as Error).message,
          mode: 'define',
          format: 'error',
          space: METTA_BELIEF_SPACE,
        };
      }
    }
    const shouldEvaluate = mode === 'eval' || (mode === 'auto' && trimmed.startsWith('('));
    if (!shouldEvaluate) {
      const needle = trimmed.toLowerCase();
      return {
        query: trimmed,
        atoms: space.filter((a) => a.toLowerCase().includes(needle)),
        mode: 'filter',
        format: 'list',
        space: METTA_BELIEF_SPACE,
      };
    }
    try {
      const evaluated = await evaluateMeTTaExpressionWithTrace(trimmed, runtime);
      return {
        query: trimmed,
        atoms: space,
        result: evaluated.result,
        trace: evaluated.steps,
        mode,
        format: 'eval',
        space: METTA_BELIEF_SPACE,
      };
    } catch (error) {
      return {
        query: trimmed,
        atoms: space,
        error: (error as Error).message,
        mode,
        format: 'error',
        space: METTA_BELIEF_SPACE,
      };
    }
  };
}

export interface NotebookBrief {
  title: string;
  beliefs: { term: string; f: number; c: number }[];
  contradictions: string[];
  audit: KnowledgeAuditEntry[];
}

/** Deterministic notebook brief over NAR beliefs, contradictions and curation audit. */
export function createNotebookArtifacts(
  nar: () => NarLike | undefined,
  audit: () => Promise<KnowledgeAuditEntry[]> = async () => []
): AgentArtifactOps {
  const brief = async (): Promise<NotebookBrief> => ({
    title: 'Notebook brief',
    beliefs: (nar()?.getBeliefs?.() ?? [])
      .map((b) => ({ term: b.term.toString(), f: b.truth.f, c: b.truth.c }))
      .sort((a, b) => a.term.localeCompare(b.term)),
    contradictions: [],
    audit: await audit(),
  });

  const render = (data: NotebookBrief, format: ArtifactFormat): string => {
    switch (format) {
      case 'mermaid':
        return [
          'graph LR',
          ...data.beliefs.flatMap((b, i) => {
            const match = b.term.match(/^\(\s*([^)]+?)\s+-->\s+([^)]+?)\s*\)$/);
            if (!match) return [`  c${i}["${b.term.replace(/"/g, "'")}"]`];
            return [
              `  s${i}["${(match[1] ?? '').trim().replace(/"/g, "'")}"] -->|f${b.f.toFixed(2)} c${b.c.toFixed(2)}| o${i}["${(match[2] ?? '').trim().replace(/"/g, "'")}"]`,
            ];
          }),
        ].join('\n');
      case 'narsese':
        return [
          ...data.beliefs.map((b) => `${b.term}. %${b.f.toFixed(2)};${b.c.toFixed(2)}%`),
          ...data.contradictions.map((term) => `? ${term}`),
        ].join('\n');
      case 'text':
        return [
          data.title,
          ...data.beliefs.map((b) => `${b.term} f=${b.f.toFixed(2)} c=${b.c.toFixed(2)}`),
        ].join('\n');
      case 'markdown':
        return [
          `# ${data.title}`,
          '',
          '## Claims',
          ...(data.beliefs.length
            ? data.beliefs.map(
                (b) => `- \`${b.term}\` — f=${b.f.toFixed(2)} c=${b.c.toFixed(2)}`
              )
            : ['- None']),
          '',
          '## Contradictions',
          ...(data.contradictions.length ? data.contradictions.map((t) => `- \`${t}\``) : ['- None']),
          '',
          '## Curation audit',
          ...(data.audit.length
            ? data.audit.map((e) => `- ${e.action} \`${e.term}\` (${e.ok ? 'ok' : 'failed'})`)
            : ['- None']),
        ].join('\n');
    }
  };

  const id = 'notebook-brief';
  return {
    list: async (): Promise<ArtifactFrame[]> => {
      const data = await brief();
      return [
        { id, title: data.title, format: 'markdown', size: render(data, 'markdown').length },
      ];
    },
    read: async (artifactId) => {
      if (artifactId !== id) return undefined;
      const data = await brief();
      return { id, title: data.title, format: 'markdown', content: render(data, 'markdown') };
    },
    export: async (format, title) => {
      const data = await brief();
      if (title) data.title = title;
      const ext = format === 'markdown' ? 'md' : format === 'narsese' ? 'nal' : format;
      return {
        filename: `notebook-brief.${ext}`,
        format,
        content: render(data, format),
      };
    },
  };
}

const artifactFormat = (name: string): ArtifactFormat => {
  const ext = name.split('.').pop()?.toLowerCase();
  if (ext === 'md' || ext === 'markdown') return 'markdown';
  if (ext === 'mmd' || ext === 'mermaid') return 'mermaid';
  if (ext === 'nal' || ext === 'narsese') return 'narsese';
  return 'text';
};

/** Read generated outputs from the adaptive workspace `artifacts/` directory. */
export function createWorkspaceArtifacts(root: string): AgentArtifactOps {
  const dir = join(root, 'artifacts');
  const listFiles = async (): Promise<{ id: string; title: string; format: ArtifactFormat; path: string }[]> => {
    try {
      const names = (await readdir(dir)).filter((n) => !n.startsWith('_')).sort();
      return names.map((name) => ({
        id: name,
        title: name.replace(/\.[^.]+$/, ''),
        format: artifactFormat(name),
        path: join(dir, name),
      }));
    } catch {
      return [];
    }
  };
  return {
    list: async () =>
      (await listFiles()).map(({ id, title, format }) => ({ id, title, format })),
    read: async (id) => {
      const file = (await listFiles()).find((f) => f.id === id);
      if (!file) return undefined;
      return { id, title: file.title, format: file.format, content: await readFile(file.path, 'utf8') };
    },
    export: async (format, title) => {
      const files = await listFiles();
      const contents = await Promise.all(files.map((f) => readFile(f.path, 'utf8')));
      const ext = format === 'markdown' ? 'md' : format === 'narsese' ? 'nal' : format;
      return {
        filename: `${(title ?? 'artifacts').replace(/[^a-z0-9-_]+/gi, '-').toLowerCase()}.${ext}`,
        format,
        content: files.map((f, i) => contents[i]).join('\n\n'),
      };
    },
  };
}

/** Shareable URL state backed by a bounded in-memory snapshot registry. */
export function createShareLinks(): AgentShareOps {
  const shares = new Map<string, { title?: string; focus?: string; at: number }>();
  let seq = 0;
  return {
    create: async ({ title, focus }) => {
      seq++;
      const id = `share-${seq}`;
      shares.set(id, { title, focus, at: Date.now() });
      if (shares.size > 50) shares.delete(shares.keys().next().value!);
      const params = new URLSearchParams({ lens: 'belief' });
      if (focus) params.set('focus', focus);
      return { id, url: `#${params.toString()}` };
    },
  };
}
