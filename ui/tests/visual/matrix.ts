import type { Page } from '@playwright/test';
import { mintCognitiveEvent } from '@senars/schemas';
import type { TestControl } from '../framework/utils/test-control';
import { GENERATED_VISUAL_CELLS } from './generated-cells';

export type VisualContext = {
  page: Page;
  control: TestControl;
  /** Force a deterministic graph layout and let it settle. */
  settle: (layout?: string) => Promise<void>;
};

export type VisualCell = {
  /** Stable flat handle; also the snapshot file name and gallery anchor. */
  id: string;
  /** Contact-sheet section. */
  group: string;
  title: string;
  /** One-sentence caption for the gallery: what it shows and what you can do. */
  explain?: string;
  /** The §P1 coverage key this cell satisfies: `overlay:<id>` | `renderer:<id>` | … */
  surface?: string;
  /** Led in the gallery's Journeys strip (≤6) — proves the paradigm, not just coverage. */
  journey?: boolean;
  /** Scenario loaded through the real engine before the page boots. */
  scenario?: string;
  /** URL applied through the real boot-hydration path. */
  hash?: string;
  viewport?: { width: number; height: number };
  /** Deterministic layout forced after data arrives (defaults to breadthfirst). */
  layout?: string;
  /** Mask these selectors to exclude volatile regions (e.g. live counters). */
  mask?: string[];
  /** Extra, cell-specific preparation. */
  prepare?: (ctx: VisualContext) => Promise<void>;
};

const NARROW = { width: 640, height: 900 } as const;
const MEDIUM = { width: 1024, height: 768 } as const;

/** Kinds whose block carries a typed artifact, so the artifact viewer has content. */
const ARTIFACT_KINDS = [
  'derivation',
  'table',
  'code',
  'math',
  'chart',
  'image',
  'diagram',
  'tool-result',
] as const;

/** One deterministic concept the engine-free fixtures render, so captures never drift. */
const STUB_NODE = {
  id: 'concept:stub',
  nodeType: 'nar:concept',
  label: '(robin-->bird)',
  term: '(robin-->bird)',
  priority: 0.5,
  confidence: 1,
} as const;

/** Replace engine state with one known concept and no events, before capture. */
const isolateGraph = (page: Page): Promise<void> =>
  page.evaluate((node) => {
    const api = (window as Record<string, unknown>).__testApi as {
      store?: { setState?: (path: string, value: unknown) => void };
    };
    api?.store?.setState?.('cognitiveEvents', []);
    api?.store?.setState?.('graphNodes', new Map([[node.id, node]]));
    api?.store?.setState?.('graphEdges', new Map());
  }, STUB_NODE);

/**
 * Seed `$workspaceGraph` directly with synthetic blocks, **bypassing** the
 * projection pipeline (`$chatMessages → projectChat → projectWorkspace`) on
 * purpose: a density/budget cell needs many bodies deterministically, so it
 * proves the *renderer* holds under load, not that a projection produces the
 * blocks. Cells whose question is what the pipeline emits must project instead.
 */
const seedBlocks = (page: Page, blocks: readonly Record<string, unknown>[]): Promise<void> =>
  page.evaluate((seeded) => {
    const api = (window as Record<string, unknown>).__testApi as {
      store?: { setState?: (path: string, value: unknown) => void };
    };
    const map = new Map<string, unknown>();
    const roots: string[] = [];
    for (const block of seeded) {
      map.set(block.id as string, block);
      roots.push(block.id as string);
    }
    api?.store?.setState?.('workspaceGraph', {
      blocks: map,
      links: new Map(),
      roots,
      selection: new Set(),
    });
  }, blocks);

/** One dataset per view shape, rendered through the real `<s-view>` host. */
const VIEW_FIXTURES: Record<string, unknown> = {
  graph: { kind: 'text', lines: ['(robin-->bird)'] },
  series: {
    kind: 'series',
    series: [
      { id: 'frequency', label: 'Frequency', values: [0.5, 0.7, 0.9] },
      { id: 'confidence', label: 'Confidence', values: [0.9, 0.85, 0.8] },
    ],
  },
  tree: {
    kind: 'tree',
    roots: [
      {
        id: 'root',
        label: '(robin-->animal)',
        children: [
          { id: 'p1', label: '(robin-->bird)' },
          { id: 'p2', label: '(bird-->animal)' },
        ],
      },
    ],
  },
  table: {
    kind: 'table',
    columns: [
      { id: 'term', label: 'Term' },
      { id: 'nodeType', label: 'Type' },
      { id: 'priority', label: 'Priority' },
      { id: 'confidence', label: 'Confidence' },
    ],
    rows: [
      { id: 'robin-bird', term: '(robin --> bird)', nodeType: 'nar:concept', priority: 0.9, confidence: 0.81 },
      { id: 'bird-animal', term: '(bird --> animal)', nodeType: 'nar:concept', priority: 0.9, confidence: 0.9 },
    ],
  },
  text: {
    kind: 'text',
    lines: ['robin is a bird,', 'bird is an animal,', 'therefore robin is an animal.'],
  },
  code: {
    kind: 'code',
    language: 'narsese',
    lines: ['<robin --> bird>.', '<bird --> animal>.', '<robin --> animal>?'],
  },
  diff: {
    kind: 'diff',
    from: 'revision 1',
    to: 'revision 2',
    lines: [
      { kind: 'context', text: '<robin --> bird>.' },
      { kind: 'del', text: '<swan --> white>. [f=1.00, c=0.90]' },
      { kind: 'add', text: '<swan --> white>. [f=0.90, c=0.70]' },
    ],
  },
};

/**
 * Mount a real `<s-view>` over the shell with one shape + dataset. The view
 * system's only entry point is the host element, so a shape is best captured by
 * giving it the host and a source — no bespoke rendering path exists to cover.
 */
const mountView =
  (shape: string): VisualCell['prepare'] =>
  async ({ page }) => {
    await page.evaluate(
      ([activeShape, dataset]) => {
        const frame = document.createElement('section');
        frame.setAttribute('data-view-fixture', activeShape);
        frame.style.cssText =
          'position:fixed;inset:3.5rem 1.5rem 5.5rem 1.5rem;z-index:100000;' +
          'background:var(--colors-semantic-bg-base);' +
          'border:1px solid var(--colors-semantic-border-subtle);';
        const host = document.createElement('s-view') as HTMLElement & {
          spec?: unknown;
          budget?: string;
          chrome?: boolean;
        };
        host.spec = {
          id: 'view-fixture',
          title: `${activeShape} view`,
          shapes: [activeShape],
          source: { get: () => dataset },
        };
        host.budget = 'full';
        host.chrome = true;
        host.setAttribute('style', 'height:100%');
        frame.append(host);
        document.body.append(frame);
      },
      [shape, VIEW_FIXTURES[shape]] as const
    );
    await page.waitForTimeout(400);
  };

/**
 * Mount a real `<s-view>` in its empty slot, proving the descriptor-driven
 * `states.empty` renders through `<s-empty-state>` rather than the generic text.
 */
const mountEmptyView: VisualCell['prepare'] = async ({ page }) => {
  await page.evaluate(() => {
    const frame = document.createElement('section');
    frame.setAttribute('data-view-fixture', 'empty');
    frame.style.cssText =
      'position:fixed;inset:3.5rem 1.5rem 5.5rem 1.5rem;z-index:100000;' +
      'background:var(--colors-semantic-bg-base);' +
      'border:1px solid var(--colors-semantic-border-subtle);';
    const host = document.createElement('s-view') as HTMLElement & {
      spec?: unknown;
      budget?: string;
      chrome?: boolean;
    };
    host.spec = {
      id: 'view-empty-fixture',
      title: 'Empty view',
      shapes: ['table'],
      source: {
        get: () => ({ kind: 'table', columns: [{ id: 'term', label: 'Term' }], rows: [] }),
      },
      states: {
        empty: {
          icon: 'brain',
          heading: 'No concepts yet',
          description: 'Send a message to start populating the knowledge graph',
        },
      },
    };
    host.budget = 'full';
    host.chrome = true;
    host.setAttribute('style', 'height:100%');
    frame.append(host);
    document.body.append(frame);
  });
  await page.waitForTimeout(400);
};

/** Drive the shell into a connection state through the real store. */
const setConnection =
  (state: string): VisualCell['prepare'] =>
  async ({ page }) => {
    await page.evaluate((next) => {
      (
        (window as Record<string, unknown>).__testApi as {
          store?: { setState?: (path: string, value: unknown) => void };
        }
      )?.store?.setState?.('connectionState', next);
    }, state);
    await page.waitForTimeout(250);
  };

/** Clear every workspace source so the shell shows its empty state. */
const emptyShell: VisualCell['prepare'] = async ({ page }) => {
  await page.evaluate(() => {
    const api = (window as Record<string, unknown>).__testApi as {
      store?: { setState?: (path: string, value: unknown) => void };
    };
    api?.store?.setState?.('graphNodes', new Map());
    api?.store?.setState?.('graphEdges', new Map());
    api?.store?.setState?.('cognitiveEvents', []);
    api?.store?.setState?.('chatMessages', []);
  });
  await page.waitForTimeout(400);
};

/** Surface the error boundary through its real `app-error` event. */
const raiseAppError: VisualCell['prepare'] = async ({ page }) => {
  await page.evaluate(() => {
    window.dispatchEvent(
      new CustomEvent('app-error', {
        detail: {
          message: 'Projection worker failed to reduce the derivation graph',
          detail:
            'Error: reduce() of undefined\n    at projectDerivations (workspace-projection.ts)',
        },
      })
    );
  });
  await page.waitForTimeout(300);
};

/**
 * Apply a fixture, then settle — the server's `/test/pause` now drains
 * the derivation recorder synchronously, so no quiet-window wait is needed.
 */
const inQuietWindow = async (
  page: Page,
  settle: VisualContext['settle'],
  apply: () => Promise<void>
): Promise<void> => {
  await apply();
  await settle();
};

/** Seed the MeTTa substrate (atoms/skills + rewrite edges) via the server. */
const seedMetta: VisualCell['prepare'] = async ({ control, settle }) => {
  await control.seedMetta();
  await settle();
};

/** Seed the budget/gate cognitive events via the server. */
const seedGates: VisualCell['prepare'] = async ({ control, settle }) => {
  await control.seedGates();
  await settle();
};

/** Open a registered overlay through the shell's own test seam. */
const openOverlay =
  (id: string): VisualCell['prepare'] =>
  async ({ page }) => {
    await page.evaluate((overlayId) => {
      (
        (window as Record<string, unknown>).__testApi as {
          overlays?: { open?: (id: string) => void };
        }
      ).overlays?.open?.(overlayId);
    }, id);
    await page.waitForTimeout(300);
  };

/** Deterministic config-change audit entries, seeded before opening the log overlay. */
const CONFIG_CHANGE_SEEDS = [
  {
    id: 'config-change-1',
    kind: 'config-change',
    role: 'system',
    title: 'Config: density',
    text: 'density: comfortable → compact',
    data: {
      before: 'comfortable',
      after: 'compact',
      language: 'json',
      from: 'density',
      to: 'density',
    },
    status: 'complete',
    createdAt: 1_700_000_000_000,
    createdBy: 'system',
  },
  {
    id: 'config-change-2',
    kind: 'config-change',
    role: 'system',
    title: 'Config: theme',
    text: 'theme: auto → dark',
    data: { before: 'auto', after: 'dark', language: 'json', from: 'theme', to: 'theme' },
    status: 'complete',
    createdAt: 1_700_000_060_000,
    createdBy: 'system',
  },
  {
    id: 'config-change-3',
    kind: 'config-change',
    role: 'system',
    title: 'Config: showMinimap',
    text: 'showMinimap: true → false',
    data: {
      before: 'true',
      after: 'false',
      language: 'json',
      from: 'showMinimap',
      to: 'showMinimap',
    },
    status: 'complete',
    createdAt: 1_700_000_120_000,
    createdBy: 'system',
  },
];

/** Seed the config-change store, then open its overlay through the shell's test seam. */
const openConfigLog: VisualCell['prepare'] = async ({ page }) => {
  await page.evaluate((blocks) => {
    const api = (window as Record<string, unknown>).__testApi as {
      store?: { setState?: (path: string, value: unknown) => void };
      overlays?: { open?: (id: string) => void };
    };
    api?.store?.setState?.('configChanges', blocks);
    api?.overlays?.open?.('config-log');
  }, CONFIG_CHANGE_SEEDS);
  await page.waitForTimeout(300);
};

/**
 * Resolve the first workspace block ref, preferring the given kinds, so overlays
 * that require a `Ref` (explain/artifact/related/block-menu) render real content.
 */
const resolveBlockRef = async (page: Page, prefer: readonly string[] = []): Promise<string> => {
  const ref = await page.evaluate(
    (kinds) => {
      const graph = (
        (window as Record<string, unknown>).__testApi as {
          store?: {
            getState?: (path: string) => { blocks?: Map<string, { id: string; kind: string }> };
          };
        }
      )?.store?.getState?.('workspaceGraph');
      const blocks = graph?.blocks ? [...graph.blocks.values()] : [];
      const preferred = kinds.length
        ? blocks.find((block) => kinds.includes(block.kind))
        : undefined;
      return (preferred ?? blocks[0])?.id ?? null;
    },
    [...prefer]
  );
  if (!ref) throw new Error('no workspace block to reference');
  return ref;
};

const CHAT_BASE = 1_700_000_000_000;

type SeedTurn = { id: string; role: 'user' | 'agent'; content: string };

/**
 * A conversation that exercises every conversation-layout substrate: ordered
 * turns, `responds-to` discourse, headings, a Markdown table (a `table` block
 * with payload) and a fenced code block. Seeded through the real chat store, so
 * the workspace projection builds the blocks the layouts arrange.
 */
const CHAT_TURNS: readonly SeedTurn[] = [
  { id: 'turn-1', role: 'user', content: 'What follows about robins from the taxonomy?' },
  {
    id: 'turn-2',
    role: 'agent',
    content:
      '## Derivation\n\nA robin is a bird; a bird is an animal, so a robin is an animal.\n\n| Premise | Relation |\n| --- | --- |\n| robin | bird |\n| bird | animal |\n\n```narsese\n<robin --> animal>.\n```',
  },
  { id: 'turn-3', role: 'user', content: 'And what does the swan colour evidence show?' },
  {
    id: 'turn-4',
    role: 'agent',
    content:
      '### Conflicting evidence\n\nTwo beliefs compete for the swan:\n\n- swan is white\n- swan is black\n\nRevision weighs the two by confidence.',
  },
];

/** Chat messages shaped for `$chatMessages`, with deterministic ids and order. */
const chatMessages = (turns: readonly SeedTurn[]) => {
  let lastUser = '';
  return turns.map((turn, index) => {
    const threadRoot = turn.role === 'user' ? turn.id : lastUser || turn.id;
    if (turn.role === 'user') lastUser = turn.id;
    return {
      id: turn.id,
      role: turn.role,
      content: turn.content,
      timestamp: CHAT_BASE + index * 1000,
      parentId: null,
      threadRootId: threadRoot,
      supports: [],
      contradicts: [],
      derivesFrom: [],
    };
  });
};

/**
 * Seed the conversation through the real `$chatMessages` store, then re-settle
 * so the workspace projection's new blocks are laid out before capture.
 *
 * The engine graph is isolated first (see `isolateGraph`): conversation layouts
 * arrange the conversation, so leaving the reasoning layer in would swamp the
 * frame. The server's `/test/pause` now drains the derivation recorder
 * synchronously, so no quiet-window wait is needed.
 */
const seedConversation =
  (layout?: string, isolate = true): VisualCell['prepare'] =>
  async ({ page, settle }) => {
    if (isolate) await isolateGraph(page);
    await page.evaluate((messages) => {
      const api = (window as Record<string, unknown>).__testApi as {
        store?: { setState?: (path: string, value: unknown) => void };
      };
      api?.store?.setState?.('chatMessages', messages);
    }, chatMessages(CHAT_TURNS));
    await settle(layout);
    if (isolate) {
      await isolateGraph(page);
      await settle(layout);
    }
  };

/**
 * Select one workspace block in the graph, through the viewport's own selection
 * seam, after seeding the conversation in a deterministic layout — the chat⇄graph
 * selection loop (§Move 1.4). The conversation layout supplies the positions, so
 * the highlight lands on a stable frame.
 */
const selectConversationBlock =
  (prefer: readonly string[] = []): VisualCell['prepare'] =>
  async (ctx) => {
    await seedConversation('chronological-flow')(ctx);
    const ref = await resolveBlockRef(ctx.page, prefer);
    await ctx.page.evaluate((id) => {
      (
        (window as Record<string, unknown>).__testApi as {
          graph?: { selectBlock?: (id: string) => void };
        }
      )?.graph?.selectBlock?.(id);
    }, ref);
    await ctx.page.waitForTimeout(400);
  };

/** Show a live agent reply mid-stream in the chat surface. */
const streamReply: VisualCell['prepare'] = async ({ page, settle }) => {
  await page.evaluate((messages) => {
    const api = (window as Record<string, unknown>).__testApi as {
      store?: { setState?: (path: string, value: unknown) => void };
    };
    api?.store?.setState?.('chatMessages', messages);
  }, chatMessages(CHAT_TURNS));
  await settle();
  await page.evaluate(() => {
    const api = (window as Record<string, unknown>).__testApi as {
      store?: { setState?: (path: string, value: unknown) => void };
    };
    api?.store?.setState?.(
      'streamingDelta',
      'A robin is a bird; a bird is an animal, so by deduction a robin is an anim'
    );
  });
  await page.waitForTimeout(400);
};

/** Open the tool-approval prompt the chat loop raises before a tool runs. */
const requestToolApproval: VisualCell['prepare'] = async ({ page }) => {
  await page.evaluate(() => {
    (
      (window as Record<string, unknown>).__testApi as {
        overlays?: { open?: (id: string) => void };
      }
    )?.overlays?.open?.('tool-approval');
  });
  await page.waitForTimeout(150);
  await page.evaluate(() => {
    (
      (window as Record<string, unknown>).__testApi as {
        toolApproval?: { request?: (args: Record<string, unknown>) => void };
      }
    )?.toolApproval?.request?.({
      promptType: 'confirm',
      title: 'Approve deployment',
      message: 'Deploy the revised belief set to the live knowledge base?',
    });
  });
  await page.waitForTimeout(400);
};

/** A single agent turn whose body segments into a `table` artifact (§Move 2.6). */
const EMBED_TURNS: readonly SeedTurn[] = [
  {
    id: 'turn-embed',
    role: 'agent',
    content: [
      '| Premise | Relation |',
      '| --- | --- |',
      '| robin | bird |',
      '| bird | animal |',
    ].join('\n'),
  },
];

/**
 * Seed one agent turn through the real chat projection, then zoom to the `full`
 * tier so the node mounts its body — the fractal made visible on the real
 * substrate path (§Move 2.6): `$chatMessages` → `projectChat` → a `table` block
 * whose node body embeds the live artifact view through `<s-view>`, never a
 * direct `$workspaceGraph` write.
 */
const embeddedViewDemo: VisualCell['prepare'] = async ({ page, settle }) => {
  await page.evaluate(() => {
    const api = (window as Record<string, unknown>).__testApi as {
      store?: { setState?: (path: string, value: unknown) => void };
    };
    api?.store?.setState?.('graphNodes', new Map());
    api?.store?.setState?.('graphEdges', new Map());
  });
  await page.evaluate((messages) => {
    const api = (window as Record<string, unknown>).__testApi as {
      store?: { setState?: (path: string, value: unknown) => void };
    };
    api?.store?.setState?.('chatMessages', messages);
  }, chatMessages(EMBED_TURNS));
  await settle('chronological-flow');
  await page.evaluate(() => {
    (
      (window as Record<string, unknown>).__testApi as {
        graph?: { setZoom?: (level: number) => void };
      }
    )?.graph?.setZoom?.(1.6);
  });
  await page.waitForTimeout(600);
};

/**
 * Seed `count` workspace blocks and zoom to the `full` tier, so the node-body
 * budget caps the mounted HTML and surfaces the held-back remainder (§Move 2.2).
 */
const manyBodiesDemo =
  (count: number): VisualCell['prepare'] =>
  async ({ page, settle }) => {
    await isolateGraph(page);
    await seedBlocks(
      page,
      Array.from({ length: count }, (_, index) => ({
        id: `budget-${index}`,
        kind: 'paragraph',
        role: 'assistant',
        text: `Derived belief ${index}: (robin-->animal) holds.`,
        status: 'complete',
        createdAt: index,
        createdBy: 'system',
      }))
    );
    await settle('concentric');
    await page.evaluate(() => {
      (
        (window as Record<string, unknown>).__testApi as {
          graph?: { setZoom?: (level: number) => void };
        }
      )?.graph?.setZoom?.(2);
    });
    await page.waitForTimeout(600);
  };

/**
 * Seed a `derivation.record` event through the real projection (§3.3): the block
 * is a standalone root whose node body embeds the step-by-step proof tree
 * (Move 2.7), the same tree the artifact viewer shows.
 */
const DERIVATION_RECORD_EVENT = mintCognitiveEvent('derivation.record', {
  engine: 'nar',
  timestamp: 0,
  correlationId: 'derivation-record-demo',
  payload: {
    derivationId: '00000000-0000-4000-8000-000000000001',
    taskId: '00000000-0000-4000-8000-000000000002',
    goalTerm: '(robin-->animal)',
    steps: [
      {
        stepId: '00000000-0000-4000-8000-000000000003',
        ruleId: 'deduction',
        ruleCategory: 'structural',
        premises: ['(robin-->bird)', '(bird-->animal)'],
        conclusion: '(robin-->animal)',
        truth: { frequency: 0.81, confidence: 0.36 },
        evidenceLineage: ['00000000-0000-4000-8000-000000000004'],
        independence: 'independent',
      },
    ],
    finalTruth: { frequency: 0.81, confidence: 0.36 },
    totalCycles: 3,
    maxDepthReached: 1,
    timestamp: 0,
    engine: 'nar',
  },
});

const derivationRecordDemo: VisualCell['prepare'] = async ({ page, settle }) => {
  await page.evaluate((event) => {
    const api = (window as Record<string, unknown>).__testApi as {
      store?: { setState?: (path: string, value: unknown) => void };
    };
    api?.store?.setState?.('graphNodes', new Map());
    api?.store?.setState?.('graphEdges', new Map());
    api?.store?.setState?.('cognitiveEvents', [event]);
  }, DERIVATION_RECORD_EVENT);
  await settle('breadthfirst');
  await page.evaluate(() => {
    (
      (window as Record<string, unknown>).__testApi as {
        graph?: { setZoom?: (level: number) => void };
      }
    )?.graph?.setZoom?.(2);
  });
  await page.waitForTimeout(600);
};

/** Open a ref-bearing overlay through the shell test seam, with a real block. */
const openOverlayWithRef =
  (id: string, prefer?: readonly string[]): VisualCell['prepare'] =>
  async ({ page }) => {
    const ref = await resolveBlockRef(page, prefer);
    await page.evaluate(
      ([overlayId, blockRef]) => {
        (
          (window as Record<string, unknown>).__testApi as {
            overlays?: { open?: (id: string, ref?: string) => void };
          }
        ).overlays?.open?.(overlayId, blockRef);
      },
      [id, ref] as const
    );
    await page.waitForTimeout(300);
  };

/**
 * Seed the teleological workspace with goal blocks before capture, so the Goals
 * app shows a populated objective list rather than its empty state.
 */
const seedGoals: VisualCell['prepare'] = async ({ page }) => {
  const blocks = [
    {
      id: 'goal-robin',
      kind: 'goal',
      role: 'user',
      text: 'Achieve (robin-->animal)!',
      status: 'active',
      createdAt: 1,
      createdBy: 'user',
    },
    {
      id: 'goal-bird',
      kind: 'goal',
      role: 'user',
      text: 'Learn (bird-->animal)!',
      status: 'pending',
      createdAt: 2,
      createdBy: 'user',
    },
    {
      id: 'goal-cat',
      kind: 'goal',
      role: 'user',
      text: 'Verify (cat-->mammal)!',
      status: 'active',
      createdAt: 3,
      createdBy: 'user',
    },
  ];
  await page.evaluate((seeded) => {
    const api = (window as Record<string, unknown>).__testApi as {
      store?: { setState?: (path: string, value: unknown) => void };
    };
    const map = new Map<string, unknown>(seeded.map((b) => [b.id, b]));
    api?.store?.setState?.('workspaceGraph', {
      blocks: map,
      links: new Map(),
      roots: seeded.map((b) => b.id),
      selection: new Set(),
    });
  }, blocks);
  await page.waitForTimeout(300);
};

/** A composed Workspace preset addressed by `?preset=<id>`. */
const workspacePreset = (
  id: string,
  title: string,
  explain: string,
  preset: string,
  mask?: string[]
): VisualCell => ({
  id,
  group: 'Workspace',
  title,
  explain,
  hash: `?preset=${preset}`,
  ...(mask ? { mask } : {}),
});

const labPreset = (
  id: string,
  title: string,
  explain: string,
  preset: string,
  mask?: string[]
): VisualCell => {
  const map: Record<string, string> = {
    'chat-graph': 'workspace-graph',
    triple: 'workspace',
    'console-graph': 'workspace-console',
    'notebook-graph': 'workspace-notebook',
  };
  return workspacePreset(id, title, explain, map[preset] ?? 'workspace', mask);
};

const studioPreset = (id: string, title: string, explain: string, preset: string): VisualCell => {
  const map: Record<string, string> = {
    'graph-3d': 'workspace-graph-3d',
    instrument: 'workspace-instrument',
    'debug-desk': 'workspace-debug',
    authoring: 'workspace-authoring',
  };
  return workspacePreset(id, title, explain, map[preset] ?? 'workspace');
};

const appPage = (id: string, title: string, explain: string, preset: string): VisualCell =>
  workspacePreset(id, title, explain, preset);

/**
 * The curated visual matrix. Cells are data: the spec renders each through the
 * real boot path, `surface` keys the §P1 coverage contract (see
 * `visual-coverage.test.ts`), and layouts are forced deterministic because
 * force layouts seed positions from `Math.random`.
 *
 * Base cells are generated from the surface registry (see `generate-visual-cells.ts`);
 * hand-curated cells below override/extend by `id`.
 */
const HAND_CURATED_CELLS: VisualCell[] = [
  // Renderers — one per registered WorkspaceRenderer.
  {
    id: 'graph-belief-bootstrap',
    group: 'Renderers',
    title: 'Graph renderer — bootstrap',
    surface: 'renderer:graph-2d',
    hash: '?preset=workspace-graph',
  },
  {
    id: 'renderer-notebook-bootstrap',
    group: 'Renderers',
    title: 'Notebook renderer — bootstrap',
    surface: 'renderer:notebook',
    hash: '#panels=none&renderer=notebook',
  },
  {
    id: 'renderer-graph-3d-bootstrap',
    group: 'Renderers',
    title: '3D graph renderer — bootstrap',
    surface: 'renderer:graph-3d',
    scenario: 'basic-derivation',
    hash: '#panels=none&renderer=graph-3d',
  },
  // Boot default surface guard (TODO21 area F): deliberately no renderer
  // param — captures whatever a stranger gets on fresh boot (graph-3d
  // since the swap). Every other cell pins its renderer explicitly.
  {
    id: 'boot-default-surface',
    group: 'Renderers',
    title: 'Boot default surface',
    scenario: 'basic-derivation',
    hash: '#panels=none',
  },

  // Graph states and lenses.
  {
    id: 'graph-belief-derivation',
    group: 'Graph',
    title: 'Belief lens — transitive derivation',
    scenario: 'basic-derivation',
    hash: '?preset=workspace-graph',
  },
  {
    id: 'notebook-derivations',
    group: 'Notebook',
    title: 'Notebook — derivations',
    scenario: 'basic-derivation',
    surface: 'renderer:notebook',
    hash: '#panels=none&renderer=notebook',
  },
  {
    id: 'graph-goal-lens',
    group: 'Lenses',
    title: 'Goal lens — concentric by priority',
    hash: '#panels=none&lens=goal&renderer=graph-2d',
    layout: 'concentric',
  },
  {
    id: 'graph-conflict-lens',
    group: 'Lenses',
    title: 'Conflict lens — competing evidence',
    scenario: 'conflicting-evidence',
    hash: '#panels=none&lens=contradiction&renderer=graph-2d',
    layout: 'breadthfirst',
  },
  {
    id: 'graph-conversation',
    group: 'Graph',
    title: 'Conversation as graph — turns with bodies',
    hash: '#panels=none&scope=conversation&layout=chronological-flow&renderer=graph-2d',
    layout: 'chronological-flow',
    prepare: seedConversation('chronological-flow'),
  },

  // Proving cells (Move 1.4): the live chat⇄graph loop, not a static graph.
  {
    id: 'chat-graph-context',
    group: 'Journeys',
    title: 'Chat ⇄ graph — selecting a turn highlights its node',
    journey: true,
    hash: '#panels=none&scope=conversation&layout=chronological-flow&renderer=graph-2d',
    layout: 'chronological-flow',
    prepare: selectConversationBlock(['turn', 'claim', 'paragraph']),
  },
  {
    id: 'chat-streaming',
    group: 'Journeys',
    title: 'Chat — agent reply mid-stream',
    journey: true,
    hash: '#panels=chat&renderer=graph-2d',
    prepare: streamReply,
  },
  {
    id: 'chat-tool-approval',
    group: 'Journeys',
    title: 'Chat — tool approval before a tool runs',
    journey: true,
    hash: '#panels=chat&renderer=graph-2d',
    prepare: requestToolApproval,
  },

  // Fractal (Move 2): a node's full tier embeds a live projection.
  {
    id: 'embedded-view-demo',
    group: 'Fractal',
    title: 'Fractal — node full tier embeds a nested projection',
    hash: '#panels=none&scope=conversation&layout=chronological-flow&renderer=graph-2d',
    prepare: embeddedViewDemo,
  },
  {
    id: 'derivation-record-demo',
    group: 'Fractal',
    title: 'Fractal — a derivation record embeds its proof tree in the node body',
    hash: '?preset=workspace-graph',
    prepare: derivationRecordDemo,
  },
  {
    id: 'html-body-budget',
    group: 'Fractal',
    title: 'Node budget — over-budget bodies are surfaced, not silent',
    hash: '?preset=workspace-graph',
    prepare: manyBodiesDemo(30),
  },

  // Conversation layouts (§5.3) — arrange the seeded conversation; concept
  // layouts (§3.4) — arrange the reasoning structure. Every registered layout
  // has a cell (visual-coverage contract).
  {
    id: 'layout-chronological-flow',
    group: 'Layouts',
    title: 'Conversation — chronological flow',
    surface: 'layout:chronological-flow',
    hash: '#panels=none&scope=conversation&layout=chronological-flow&renderer=graph-2d',
    layout: 'chronological-flow',
    prepare: seedConversation('chronological-flow'),
  },
  {
    id: 'layout-semantic-map',
    group: 'Layouts',
    title: 'Conversation — semantic map',
    surface: 'layout:semantic-map',
    hash: '#panels=none&scope=conversation&layout=semantic-map&renderer=graph-2d',
    layout: 'semantic-map',
    prepare: seedConversation('semantic-map'),
  },
  {
    id: 'layout-artifact-map',
    group: 'Layouts',
    title: 'Conversation — artifact map',
    surface: 'layout:artifact-map',
    hash: '#panels=none&scope=conversation&layout=artifact-map&renderer=graph-2d',
    layout: 'artifact-map',
    prepare: seedConversation('artifact-map'),
  },
  {
    id: 'layout-source-view',
    group: 'Layouts',
    title: 'Conversation — source view',
    surface: 'layout:source-view',
    hash: '#panels=none&scope=conversation&layout=source-view&renderer=graph-2d',
    layout: 'source-view',
    prepare: seedConversation('source-view'),
  },
  {
    id: 'layout-reasoning-provenance',
    group: 'Layouts',
    title: 'Reasoning — provenance',
    surface: 'layout:reasoning-provenance',
    scenario: 'basic-derivation',
    hash: '#panels=none&layout=reasoning-provenance&renderer=graph-2d',
    layout: 'reasoning-provenance',
  },
  {
    id: 'layout-gate-pipeline',
    group: 'Layouts',
    title: 'Reasoning — gate pipeline',
    surface: 'layout:gate-pipeline',
    scenario: 'basic-derivation',
    hash: '#panels=none&layout=gate-pipeline&renderer=graph-2d',
    layout: 'gate-pipeline',
  },
  {
    id: 'layout-contradiction-neighborhood',
    group: 'Layouts',
    title: 'Reasoning — contradiction neighborhood',
    surface: 'layout:contradiction-neighborhood',
    scenario: 'conflicting-evidence',
    hash: '#panels=none&lens=contradiction&layout=contradiction-neighborhood&renderer=graph-2d',
    layout: 'contradiction-neighborhood',
  },
  {
    id: 'layout-budget-resource',
    group: 'Layouts',
    title: 'Reasoning — budget/resource lanes',
    surface: 'layout:budget-resource',
    scenario: 'basic-derivation',
    hash: '#panels=none&layout=budget-resource&renderer=graph-2d',
    layout: 'budget-resource',
  },

  // Views (§3.3) — each registered view shape through the one `<s-view>` host.
  {
    id: 'view-graph',
    group: 'Views',
    title: 'View — graph',
    surface: 'view:graph',
    hash: '?preset=workspace-graph',
    prepare: mountView('graph'),
  },
  {
    id: 'view-series',
    group: 'Views',
    title: 'View — series',
    surface: 'view:series',
    hash: '?preset=workspace-graph',
    prepare: mountView('series'),
  },
  {
    id: 'view-tree',
    group: 'Views',
    title: 'View — tree',
    surface: 'view:tree',
    hash: '?preset=workspace-graph',
    prepare: mountView('tree'),
  },
  {
    id: 'view-table',
    group: 'Views',
    title: 'View — table',
    surface: 'view:table',
    hash: '?preset=workspace-graph',
    prepare: mountView('table'),
  },
  {
    id: 'view-text',
    group: 'Views',
    title: 'View — text',
    surface: 'view:text',
    hash: '?preset=workspace-graph',
    prepare: mountView('text'),
  },
  {
    id: 'view-code',
    group: 'Views',
    title: 'View — code',
    surface: 'view:code',
    hash: '?preset=workspace-graph',
    prepare: mountView('code'),
  },
  {
    id: 'view-diff',
    group: 'Views',
    title: 'View — diff',
    surface: 'view:diff',
    hash: '?preset=workspace-graph',
    prepare: mountView('diff'),
  },
  {
    id: 'view-empty',
    group: 'Views',
    title: 'View — empty state',
    surface: 'view:empty',
    hash: '?preset=workspace-graph',
    prepare: mountEmptyView,
  },

  // Scenarios (§P1.3) — canonical engine states with committed baselines.
  {
    id: 'scenario-metta',
    group: 'Scenarios',
    title: 'Scenario — MeTTa substrate',
    hash: '#panels=none&renderer=notebook',
    prepare: seedMetta,
  },
  {
    id: 'scenario-budget-gate',
    group: 'Scenarios',
    title: 'Scenario — budget & gate decisions',
    hash: '#panels=none&renderer=notebook',
    prepare: seedGates,
  },

  // States (§P1.4) — the shell rendered in each reachable non-happy state.
  {
    id: 'state-empty',
    group: 'States',
    title: 'State — empty workspace',
    hash: '?preset=workspace-graph',
    prepare: emptyShell,
  },
  {
    id: 'state-loading',
    group: 'States',
    title: 'State — connecting',
    hash: '?preset=workspace-graph',
    prepare: setConnection('connecting'),
  },
  {
    id: 'state-disconnected',
    group: 'States',
    title: 'State — disconnected',
    hash: '?preset=workspace-graph',
    prepare: setConnection('disconnected'),
  },
  {
    id: 'state-reconnecting',
    group: 'States',
    title: 'State — reconnecting',
    hash: '?preset=workspace-graph',
    prepare: setConnection('reconnecting'),
  },
  {
    id: 'state-error-boundary',
    group: 'States',
    title: 'State — error boundary',
    hash: '?preset=workspace-graph',
    prepare: raiseAppError,
  },
  {
    id: 'state-wide',
    group: 'States',
    title: 'State — wide viewport (1920×1080)',
    scenario: 'basic-derivation',
    hash: '?preset=workspace-graph',
    viewport: { width: 1920, height: 1080 },
    layout: 'breadthfirst',
    prepare: async ({ settle }) => {
      await settle('breadthfirst');
    },
  },

  // Responsive.
  {
    id: 'graph-narrow',
    group: 'Responsive',
    title: 'Narrow viewport — single column',
    hash: '?preset=workspace-graph',
    viewport: NARROW,
  },
  {
    id: 'graph-medium',
    group: 'Responsive',
    title: 'Medium viewport — two column',
    hash: '?preset=workspace-graph',
    viewport: MEDIUM,
  },

  // Overlays — one per registered overlay surface.
  {
    id: 'overlay-settings',
    group: 'Overlays',
    title: 'Settings overlay',
    surface: 'overlay:settings',
    hash: '?preset=workspace-graph',
    prepare: openOverlay('settings'),
  },
  {
    id: 'overlay-palette',
    group: 'Overlays',
    title: 'Command palette',
    surface: 'overlay:palette',
    hash: '?preset=workspace-graph',
    prepare: openOverlay('palette'),
  },
  {
    id: 'overlay-shortcuts',
    group: 'Overlays',
    title: 'Keyboard shortcuts',
    surface: 'overlay:shortcuts',
    hash: '?preset=workspace-graph',
    prepare: openOverlay('shortcuts'),
  },
  {
    id: 'overlay-display',
    group: 'Overlays',
    title: 'Display popover',
    surface: 'overlay:display',
    hash: '?preset=workspace-graph',
    prepare: async ({ page }) => {
      await page.evaluate(() => {
        const api = (window as Record<string, unknown>).__testApi as {
          capabilities?: { enable?: (id: string) => void };
          overlays?: { open?: (id: string) => void };
        };
        api?.capabilities?.enable?.('uiControl');
        api?.overlays?.open?.('display');
      });
      await page.waitForTimeout(300);
    },
  },
  {
    id: 'overlay-telemetry',
    group: 'Overlays',
    title: 'Telemetry overlay',
    surface: 'overlay:telemetry',
    hash: '?preset=workspace-graph',
    prepare: openOverlay('telemetry'),
  },
  {
    id: 'overlay-timeline',
    group: 'Overlays',
    title: 'Timeline overlay',
    surface: 'overlay:timeline',
    hash: '?preset=workspace-graph',
    prepare: openOverlay('timeline'),
  },
  {
    id: 'overlay-toc',
    group: 'Overlays',
    title: 'Table of contents overlay',
    surface: 'overlay:toc',
    hash: '?preset=workspace-graph',
    prepare: openOverlay('toc'),
  },
  {
    id: 'overlay-provider',
    group: 'Overlays',
    title: 'Provider overlay',
    surface: 'overlay:provider',
    hash: '?preset=workspace-graph',
    prepare: openOverlay('provider'),
  },
  {
    id: 'overlay-explain',
    group: 'Overlays',
    title: 'Explanation overlay — block with links',
    surface: 'overlay:explain',
    journey: true,
    scenario: 'basic-derivation',
    hash: '?preset=workspace-graph',
    prepare: openOverlayWithRef('explain', ['derivation', 'claim']),
  },
  {
    id: 'overlay-artifact',
    group: 'Overlays',
    title: 'Artifact viewer — typed output',
    surface: 'overlay:artifact',
    scenario: 'basic-derivation',
    hash: '?preset=workspace-graph',
    prepare: openOverlayWithRef('artifact', ARTIFACT_KINDS),
  },
  {
    id: 'overlay-related',
    group: 'Overlays',
    title: 'Related blocks — neighborhood',
    surface: 'overlay:related',
    scenario: 'basic-derivation',
    hash: '?preset=workspace-graph',
    prepare: openOverlayWithRef('related', ['derivation', 'claim']),
  },
  {
    id: 'overlay-block-menu',
    group: 'Overlays',
    title: 'Block menu — node actions',
    surface: 'overlay:block-menu',
    scenario: 'basic-derivation',
    hash: '?preset=workspace-graph',
    prepare: openOverlayWithRef('block-menu', ['derivation', 'claim']),
  },
  {
    id: 'overlay-tool-approval',
    group: 'Overlays',
    title: 'Tool approval — pending prompt',
    surface: 'overlay:tool-approval',
    hash: '?preset=workspace-graph',
    prepare: async ({ page }) => {
      await page.evaluate(() => {
        (
          (window as Record<string, unknown>).__testApi as {
            overlays?: { open?: (id: string) => void };
          }
        )?.overlays?.open?.('tool-approval');
      });
      await page.waitForTimeout(150);
      await page.evaluate(() => {
        (
          (window as Record<string, unknown>).__testApi as {
            toolApproval?: { request?: (args: Record<string, unknown>) => void };
          }
        )?.toolApproval?.request?.({
          promptType: 'confirm',
          title: 'Approve deployment',
          message: 'Deploy the revised belief set to the live knowledge base?',
        });
      });
      await page.waitForTimeout(400);
    },
  },
  {
    id: 'overlay-config-log',
    group: 'Overlays',
    title: 'Config changes — audit trail',
    surface: 'overlay:config-log',
    hash: '?preset=workspace-graph',
    prepare: openConfigLog,
  },
  {
    id: 'overlay-breadcrumb',
    group: 'Overlays',
    title: 'Nested overlays — drill-down breadcrumb',
    scenario: 'basic-derivation',
    hash: '?preset=workspace-graph',
    prepare: async ({ page }) => {
      const ref = await resolveBlockRef(page, ['derivation', 'claim']);
      await page.evaluate((blockRef) => {
        const api = (window as Record<string, unknown>).__testApi as {
          overlays?: { open?: (id: string, ref?: string) => void };
        };
        api?.overlays?.open?.('toc');
        api?.overlays?.open?.('related', blockRef);
      }, ref);
      await page.waitForTimeout(300);
    },
  },

  // Panels.
  {
    id: 'panel-lens-designer',
    group: 'Panels',
    title: 'Lens designer',
    surface: 'panel:lens-designer',
    hash: '#panels=lens-designer&renderer=graph-2d',
  },
  {
    id: 'panel-chat',
    group: 'Panels',
    title: 'Chat history',
    surface: 'panel:chat',
    hash: '#panels=chat&renderer=graph-2d',
    prepare: seedConversation(undefined, false),
  },
  {
    id: 'panel-search',
    group: 'Panels',
    title: 'Search panel',
    surface: 'panel:search',
    hash: '#panels=search&renderer=graph-2d',
  },
  {
    id: 'panel-split',
    group: 'Panels',
    title: 'Split panel',
    surface: 'panel:split',
    hash: '#panels=split&renderer=graph-2d',
  },

  // Selection.
  {
    id: 'selection-node-detail',
    group: 'Selection',
    title: 'Node detail drawer — inspector follows selection',
    surface: 'overlay:inspector',
    journey: true,
    hash: '?preset=workspace-graph',
    prepare: async ({ page, settle }) => {
      await isolateGraph(page);
      await settle();
      await page.evaluate((nodeId) => {
        (
          (window as Record<string, unknown>).__testApi as {
            graph?: { clickNode?: (i: string) => void };
          }
        )?.graph?.clickNode?.(nodeId);
      }, STUB_NODE.id);
      await page.waitForTimeout(400);
    },
  },

  // ── Composed Workspace presets: one substrate, many projections, addressed
  //    through `?preset=<id>` on the single Workspace entry.
  labPreset(
    'lab-triple',
    'Chat · graph · notebook',
    'Three projections of one substrate side by side: say it, watch concepts form, then read the argument as a document. The composer bar re-composes the widget set live.',
    'triple'
  ),
  labPreset(
    'lab-mosaic',
    'Mosaic — six panes',
    'Chat, graph, notebook, metrics, console and explorer in one wall: every projection of the same substrate at once.',
    'mosaic'
  ),
  labPreset(
    'lab-dashboard',
    'Dashboard — the observability wall',
    'Metrics, graph and conversation together — watch the run while you drive it.',
    'dashboard'
  ),
  labPreset(
    'lab-quad',
    'Quad — 2×2 of the core projections',
    'Chat, graph, notebook and metrics in a balanced grid: the four faces of one substrate.',
    'quad'
  ),
  labPreset(
    'lab-reasoning-desk',
    'Reasoning desk',
    'Ask, read and inspect in one workspace: the composer, the document, and the live detail rail.',
    'reasoning-desk'
  ),
  labPreset(
    'lab-command-deck',
    'Command deck',
    'Console, goals and the graph they operate on — raw Narsese beside the objectives it serves.',
    'command-deck'
  ),
  labPreset(
    'lab-graph-table',
    'Graph — table',
    'The same concepts as a sortable table — truth, priority and confidence as columns.',
    'graph-table'
  ),
  labPreset(
    'lab-telemetry-wall',
    'Telemetry wall',
    'Every meter the kernel exposes, side by side above the graph.',
    'telemetry-wall'
  ),
  labPreset(
    'lab-graph-full-chrome',
    'Graph + full chrome',
    'Canvas with its own toolbar, minimap, legend and lens rail — the graph as a first-class app.',
    'graph-full-chrome'
  ),
  labPreset(
    'lab-briefing',
    'Briefing',
    'A summary rail of metrics over the canvas and the transcript.',
    'briefing'
  ),
  labPreset(
    'lab-graph-chat-timeline',
    'Graph · chat · timeline',
    'The full loop: see the state, speak to it, replay the reasoning that produced it.',
    'graph-chat-timeline',
    // Graph tile masked (S18): capture intermittently returns a stale legacy
    // frame for this tile while model/canvas are deterministic (probed);
    // graph truth is asserted by legibility + graph-belief-derivation.
    ['graph-surface']
  ),
  labPreset(
    'lab-lens-desk',
    'Lens desk',
    'Design a projection and watch it applied to the live graph.',
    'lens-desk',
    // Graph tile masked (S18): same stale-frame capture artifact as
    // lab-graph-chat-timeline (flipped once post-refresh, probed).
    ['graph-surface']
  ),
  labPreset(
    'lab-study',
    'Study — everything',
    'Chat, notebook, graph, explorer, metrics and timeline in one composition.',
    'study'
  ),
  labPreset(
    'lab-chat-notebook',
    'Chat ⇄ notebook',
    'The conversation and its readable projection, side by side.',
    'chat-notebook'
  ),
  labPreset(
    'lab-graph-explain',
    'Graph + explain',
    'The derivation made readable beside the graph it explains.',
    'graph-explain'
  ),

  studioPreset(
    'studio-chat-graph',
    'Studio — chat ⇄ graph',
    'The Studio opens on the same read/write pair: speak on the left, watch knowledge form on the right.',
    'chat-graph'
  ),
  studioPreset(
    'studio-dashboard',
    'Studio — dashboard',
    'Metrics, graph and conversation, composed in the Studio shell.',
    'dashboard'
  ),
  studioPreset(
    'studio-study',
    'Studio — study (recursive)',
    'Recursion: a Studio cell that is itself a composition — a nested chat⇄graph beside the notebook.',
    'study'
  ),

  appPage(
    'app-console',
    'Console',
    'The REPL mirror of the bot — type Narsese, watch concepts update.',
    'workspace-console'
  ),
  appPage(
    'app-mission-control',
    'Overview',
    'The default screen: derivation graph over the docked composer with the sharded Knowledge inspector and compact header status.',
    'workspace-mission-control'
  ),
  {
    ...appPage(
      'app-mission-control-narrow',
      'Overview — narrow',
      'Overview at a phone width: tabs open on the derivation graph, composer and inspector one tap away.',
      'workspace-mission-control'
    ),
    viewport: { width: 390, height: 844 },
  },
  {
    ...appPage(
      'app-mission-control-light',
      'Overview — light',
      'The default Overview in the light theme: same derivation graph, sharded Knowledge rail and quiet header.',
      'workspace-mission-control'
    ),
    hash: '?preset=workspace-mission-control&theme=light',
  },
  {
    ...appPage(
      'workspace-knowledge',
      'Knowledge — Treemap',
      'Claims sized and coloured by confidence as a treemap, with the sharded Knowledge inspector beside it.',
      'workspace-knowledge'
    ),
    scenario: 'basic-derivation',
  },
  {
    ...appPage(
      'knowledge-bubble',
      'Knowledge — Bubble',
      'The same claims dataset packed as bubbles by confidence; selection and inspector stay shared.',
      'knowledge-bubble'
    ),
    scenario: 'basic-derivation',
  },
  {
    ...appPage(
      'workspace-multi-graph',
      'Twin graph',
      'Two independent graph views over one substrate — each pane owns its zoom, lens, layout and selection.',
      'workspace-multi-graph'
    ),
    // settle() forces breadthfirst on the last-mounted viewport; re-apply
    // pane 2's authored grid layout so the seeded independence shows.
    prepare: async (ctx) => {
      await ctx.page.waitForTimeout(1000);
      await ctx.page.evaluate(() => {
        const walk = (root: ParentNode): void => {
          for (const el of root.querySelectorAll('*')) {
            if (el.tagName === 'GRAPH-VIEWPORT') {
              const vp = el as unknown as {
                viewId?: string;
                scope?: { layout: { set(v: string): void } };
                spec?: { nodes?: Array<{ id: string; visible?: boolean }> };
                adapter?: {
                  runLayout?: (n: string, o?: unknown) => void;
                  fit?: (p: string, ids?: readonly string[]) => void;
                };
              };
              if (vp.viewId === 'graph-view-1') {
                // Pin a deterministic layout for capture; the authored `cose`
                // simulation can still be settling when the shot is taken.
                vp.scope?.layout.set('breadthfirst');
                vp.adapter?.runLayout?.('breadthfirst', { animate: false });
                const ids = (vp.spec?.nodes ?? [])
                  .filter((n) => n.visible !== false)
                  .map((n) => n.id);
                vp.adapter?.fit?.('legible', ids.length > 0 ? ids : undefined);
              }
              if (vp.viewId === 'graph-view-2') {
                vp.scope?.layout.set('grid');
                vp.adapter?.runLayout?.('grid', { animate: false });
                // Frame visible nodes only, after positions settle: the
                // default fit includes hidden layers and shrinks the graph.
                const ids = (vp.spec?.nodes ?? [])
                  .filter((n) => n.visible !== false)
                  .map((n) => n.id);
                vp.adapter?.fit?.('legible', ids.length > 0 ? ids : undefined);
              }
            }
            if (el.shadowRoot) walk(el.shadowRoot);
          }
        };
        walk(document);
      });
    },
  },
  {
    id: 'app-goals',
    group: 'Apps',
    title: 'Goals',
    explain: 'The teleological workspace — objectives and the reasoning that serves them.',
    hash: '?preset=workspace&lens=goal',
    prepare: seedGoals,
  },
  appPage(
    'app-notebook',
    'Notebook',
    'The same blocks as a document — headings, claims and derivations.',
    'workspace-notebook'
  ),
  {
    id: 'adaptive-knowledge-curation',
    group: 'Journeys',
    title: 'Knowledge — claim curation with provenance',
    explain: 'Inspect a claim in the Knowledge workspace, then revise, retract or undo it with an audit trail.',
    journey: true,
    scenario: 'basic-derivation',
    hash: '?preset=workspace-graph',
    prepare: async ({ page, settle }) => {
      await settle();
      await page.locator('s-knowledge-claims [data-claim]').first().waitFor();
      await page
        .locator('s-knowledge-claims [data-claim] [data-action="inspect-claim"]')
        .first()
        .click();
      await page.locator('s-knowledge-claims [data-action="claim-detail"]').waitFor();
    },
  },
];

/** Merge generated base cells with hand-curated overrides (by id). */
const generatedById = new Map(GENERATED_VISUAL_CELLS.map((c) => [c.id, c]));
const curatedById = new Map(HAND_CURATED_CELLS.map((c) => [c.id, c]));

export const VISUAL_CELLS: VisualCell[] = [
  ...GENERATED_VISUAL_CELLS.filter((c) => !curatedById.has(c.id)),
  ...HAND_CURATED_CELLS.map((c) => ({ ...generatedById.get(c.id), ...c })),
];
