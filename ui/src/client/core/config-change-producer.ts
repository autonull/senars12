/**
 * The `config-change` producer (§3.6). Emits a `config-change` block whenever a
 * configuration value changes. The durable audit trail lives in `$configChanges`
 * (rendered by the Config Changes overlay), independent of the workspace graph,
 * which `syncWorkspaceGraph` replaces wholesale. Blocks are deliberately not
 * mirrored into the workspace graph: configuration plumbing is not conversation,
 * and mirroring flooded the Notebook and graph with `[object Object]` entries on
 * every server config sync. The diff payload is the same one the artifact
 * viewer renders.
 */

import { generateId } from '@senars/util/id';
import type { ConfigChangeData } from './block-payload';
import { configFieldFor } from './config-catalog';
import { getNestedValue, type UiConfig } from './config-schema';
import { $config, pushConfigChange } from './store';
import type { SemanticBlock } from './workspace-graph';

let previousConfig: UiConfig;

/** Record the initial config so we can diff against it. */
export function initConfigChangeProducer(): void {
  previousConfig = $config.get();
  $config.subscribe((next) => {
    const allKeys = new Set([...Object.keys(previousConfig), ...Object.keys(next)]);
    for (const key of allKeys) {
      const before = formatValue(getNestedValue(previousConfig, key));
      const after = formatValue(getNestedValue(next, key));
      // Equal after formatting covers deep-equal objects (a fresh server
      // snapshot mints new object identities) and primitive string equality.
      if (before === after) continue;
      emitConfigChange(key, before, after);
    }
    previousConfig = next;
  });
}

const isPrimitive = (value: unknown): boolean =>
  value === null || (typeof value !== 'object' && typeof value !== 'function');

/** Render a config value for the audit trail: JSON for objects, never `[object Object]`. */
const formatValue = (value: unknown): string =>
  value === undefined ? '' : isPrimitive(value) ? String(value) : JSON.stringify(value);

function emitConfigChange(key: string, before: string, after: string): void {
  const block: SemanticBlock<'config-change'> = {
    id: generateId('config-change'),
    kind: 'config-change',
    role: 'system',
    title: `Config: ${configFieldFor(key)?.label ?? key}`,
    text: `${key}: ${before} → ${after}`,
    data: {
      before,
      after,
      language: 'json',
      from: key,
      to: key,
    } satisfies ConfigChangeData,
    status: 'complete',
    createdAt: Date.now(),
    createdBy: 'system',
  };

  pushConfigChange(block);
}
