import {
  bootstrapWorkspace,
  buildContextPreview,
  cleanupExperience,
  experienceOptionsFromConfig,
  type ComponentWorkspace,
  type ExperienceMessage,
  type MemoryDocs,
} from '@senars/agent/capabilities';
import type {
  AgentActivityEntry,
  AgentComponentOps,
  AgentContextOps,
  AgentMemoryOps,
} from '@senars/protocol/index';

export interface AdaptiveOpsFeedback {
  readonly record: (
    kind: AgentActivityEntry['kind'],
    message: string,
    runId?: string,
    detail?: Record<string, unknown>
  ) => void;
  readonly notify: () => void;
}

export function createAdaptiveComponentOps(
  workspace: ComponentWorkspace,
  feedback: AdaptiveOpsFeedback
): AgentComponentOps {
  const kindOf = (id: string): 'channel' | 'tool' => (id.startsWith('channels/') ? 'channel' : 'tool');
  return {
    list: async () => {
      const snapshot = await workspace.scan();
      return {
        components: snapshot.components.map((c) => ({
          id: c.id,
          role: c.role,
          name: c.name,
          hash: c.hash,
          version: c.version,
          enabled: c.enabled,
          description: c.description,
          declaredCapabilities: [...c.declaredCapabilities],
          error: c.error,
        })),
        errors: [...snapshot.errors],
      };
    },
    read: async (id) => {
      const history = await workspace.diff(id);
      const snapshot = await workspace.scan();
      const record = snapshot.components.find((c) => c.id === id);
      return record
        ? {
            id,
            source: history.current,
            js: record.js,
            previous: history.previous,
            history: record.history.map((v) => ({ version: v.version, hash: v.hash, at: v.at })),
          }
        : undefined;
    },
    setEnabled: async (id, enabled) => {
      await workspace.setEnabled(id, enabled);
      feedback.record(kindOf(id), `${enabled ? 'Enabled' : 'Disabled'} ${id}`);
      feedback.notify();
    },
    diff: (id) => workspace.diff(id),
    rollback: async (id, version) => {
      await workspace.rollback(id, version);
      feedback.record(kindOf(id), `Rolled back ${id} to v${version}`);
      feedback.notify();
    },
    test: async (id, input) => {
      try {
        const { value, truncated } = await workspace.test(id, input);
        feedback.record(kindOf(id), `Tested ${id}: ok`);
        return { ok: true, value, truncated };
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        feedback.record(kindOf(id), `Tested ${id}: ${message}`);
        return { ok: false, value: null, error: message };
      }
    },
    bootstrap: async () => {
      const result = await bootstrapWorkspace(workspace);
      feedback.record(
        'tool',
        `Self-bootstrap: ${result.generated.length} generated, ${result.executed.length} executed`
      );
      feedback.notify();
      return result;
    },
  };
}

export function createAdaptiveMemoryOps(
  docs: MemoryDocs,
  feedback: AdaptiveOpsFeedback
): AgentMemoryOps {
  return {
    list: async () => {
      const [files, projection] = await Promise.all([docs.list(), docs.project()]);
      return {
        files,
        overflow: projection.overflow,
        maxChars: projection.maxChars,
        usedChars: projection.usedChars,
      };
    },
    read: (path) => docs.read(path),
    write: async (path, content) => {
      const file = await docs.write(path, content);
      feedback.record('tool', `Updated memory ${path}`);
      feedback.notify();
      return file;
    },
  };
}

export interface AdaptiveContextOptions {
  readonly context?: AgentContextOps;
  readonly memory?: MemoryDocs;
  readonly experience: () => readonly ExperienceMessage[];
}

export function createAdaptiveContextOps(
  options: AdaptiveContextOptions
): AgentContextOps | undefined {
  if (options.context) return options.context;
  const docs = options.memory;
  if (!docs) return undefined;
  return {
    preview: async () => {
      const memory = await docs.project();
      const bounded = cleanupExperience(options.experience(), experienceOptionsFromConfig());
      const preview = await buildContextPreview({ memory, experience: bounded.messages });
      return {
        sections: [...preview.sections],
        totalChars: preview.totalChars,
        budget: Number.isFinite(preview.budget) ? preview.budget : undefined,
        truncations: [...preview.truncations, ...bounded.truncations],
      };
    },
  };
}
