import type { MemoryProjection } from './memory-docs';
import { dumps, type ExperienceMessage } from './experience';
import { codePoints } from '@senars/util/text';

export type ContextSectionKind =
  | 'system'
  | 'channels'
  | 'transformations'
  | 'memory'
  | 'experience'
  | 'temporary';

export interface ContextSection {
  readonly kind: ContextSectionKind;
  readonly label: string;
  readonly content: string;
  readonly chars: number;
  readonly truncated?: boolean;
  readonly reason?: string;
}

export interface ContextTransform {
  readonly name: string;
  readonly order?: number;
  readonly transform: (
    messages: ExperienceMessage[],
    tools: readonly unknown[],
    ctx: Record<string, unknown>
  ) => Promise<{ messages: ExperienceMessage[]; tools?: readonly unknown[] }> | {
    messages: ExperienceMessage[];
    tools?: readonly unknown[];
  };
}

export interface ContextPreview {
  readonly sections: readonly ContextSection[];
  readonly messages: readonly ExperienceMessage[];
  readonly totalChars: number;
  readonly budget: number;
  readonly truncations: readonly string[];
}

export interface ContextPreviewOptions {
  readonly systemPrompt?: string;
  readonly channels?: readonly { readonly name: string; readonly description: string }[];
  readonly transforms?: readonly ContextTransform[];
  readonly memory?: MemoryProjection | string;
  readonly experience?: readonly ExperienceMessage[];
  readonly temporary?: readonly string[];
  readonly tools?: readonly unknown[];
  readonly maxChars?: number;
  readonly ctx?: Record<string, unknown>;
}

const section = (
  kind: ContextSectionKind,
  label: string,
  content: string,
  extra: Partial<ContextSection> = {}
): ContextSection => ({ kind, label, content, chars: codePoints(content), ...extra });

/** Deterministic prompt order (TODO.iter.1.md §5.4); transformations never abort the build. */
export async function buildContextPreview(options: ContextPreviewOptions): Promise<ContextPreview> {
  const truncations: string[] = [];
  let messages: ExperienceMessage[] = [...(options.experience ?? [])];
  let tools: readonly unknown[] = options.tools ?? [];
  const sections: ContextSection[] = [];
  const temporary = [...(options.temporary ?? [])];

  if (options.systemPrompt) {
    sections.push(section('system', 'System', options.systemPrompt));
  }
  if (options.channels?.length) {
    sections.push(
      section(
        'channels',
        'Channels',
        options.channels.map((c) => `${c.name}: ${c.description}`).join('\n')
      )
    );
  }
  const transformDescriptions = [...(options.transforms ?? [])]
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0) || a.name.localeCompare(b.name));
  if (transformDescriptions.length) {
    sections.push(
      section('transformations', 'Transformations', transformDescriptions.map((t) => t.name).join('\n'))
    );
  }
  if (options.memory) {
    const content = typeof options.memory === 'string' ? options.memory : options.memory.content;
    const overflow = typeof options.memory === 'string' ? false : options.memory.overflow;
    if (overflow) truncations.push('memory-budget');
    sections.push(
      section('memory', 'Memory', content, {
        truncated: overflow,
        reason: overflow ? 'MAX_MEMORY_CHARS exceeded; paths only' : undefined,
      })
    );
  }

  for (const transform of transformDescriptions) {
    try {
      const result = await transform.transform(messages, tools, options.ctx ?? {});
      messages = result.messages;
      if (result.tools) tools = result.tools;
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      temporary.push(`[TRANSFORMATION ERROR: ${transform.name}: ${reason}]`);
      truncations.push(`transform:${transform.name}`);
    }
  }

  sections.push(section('experience', 'Experience', messages.map(dumps).join('\n')));
  if (temporary.length) {
    sections.push(section('temporary', 'Temporary', temporary.join('\n')));
  }

  const budget = options.maxChars ?? Number.POSITIVE_INFINITY;
  let totalChars = sections.reduce((sum, s) => sum + s.chars, 0);
  const bounded: ContextSection[] = [];
  for (const entry of sections) {
    if (totalChars <= budget) {
      bounded.push(entry);
      continue;
    }
    const remaining = Math.max(0, budget - bounded.reduce((sum, s) => sum + s.chars, 0));
    if (remaining === 0) {
      truncations.push(`context-budget:${entry.kind}`);
      continue;
    }
    const marker = ' [TRUNCATED]';
    const chars = Array.from(entry.content);
    const slice = Math.max(0, remaining - codePoints(marker));
    bounded.push({
      ...entry,
      content: `${chars.slice(0, slice).join('')}${marker}`,
      chars: codePoints(`${chars.slice(0, slice).join('')}${marker}`),
      truncated: true,
      reason: 'context budget exceeded',
    });
    truncations.push(`context-budget:${entry.kind}`);
    break;
  }
  return {
    sections: bounded,
    messages,
    totalChars: bounded.reduce((sum, s) => sum + s.chars, 0),
    budget,
    truncations,
  };
}
