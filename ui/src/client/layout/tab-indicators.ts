import {
  $artifacts,
  $contextSections,
  $knowledgeAudit,
  $knowledgeClaims,
  $knowledgeContradictions,
  $memoryFiles,
  $mettaResult,
  $workspaceGraph,
} from '../core/store';
import { $activity, latestOutcomes } from '../core/outcome';
import { $unreadByPane, unreadCountFor } from '../core/unread';

export interface TabIndicator {
  readonly count?: number;
  readonly unread?: number;
}

const refusalCount = (): number =>
  latestOutcomes().filter((outcome) => outcome.status === 'refused' || outcome.status === 'error')
    .length;

const countFor = (surface: string): number => {
  switch (surface) {
    case 'knowledge-claims':
      return $knowledgeClaims.get().length;
    case 'knowledge-contradictions':
      return $knowledgeContradictions.get().length + refusalCount();
    case 'knowledge-proofs':
      return [...$workspaceGraph.get().blocks.values()].filter(
        (block) => block.kind === 'derivation-record'
      ).length;
    case 'knowledge-memory':
      return $memoryFiles.get().length;
    case 'knowledge-context':
      return $contextSections.get().length;
    case 'knowledge-metta':
      return $mettaResult.get()?.atoms.length ?? 0;
    case 'knowledge-notebook':
      return $artifacts.get().length;
    case 'knowledge-audit':
      return $knowledgeAudit.get().length;
    default:
      return 0;
  }
};

const PANE_FOR_SURFACE: Readonly<Record<string, string>> = {
  'knowledge-claims': 'knowledge',
  'console-surface': 'console',
  'notebook-surface': 'notebook',
};

export const tabIndicatorFor = (surface: string): TabIndicator => {
  const count = countFor(surface);
  const pane = PANE_FOR_SURFACE[surface];
  const unread = pane ? unreadCountFor(pane) : 0;
  return {
    ...(count > 0 ? { count } : {}),
    ...(unread > 0 ? { unread } : {}),
  };
};

export const tabTitle = (surface: string, title: string): string => {
  const { count, unread } = tabIndicatorFor(surface);
  const suffix = [
    count !== undefined ? `(${count})` : '',
    unread !== undefined ? `•${unread}` : '',
  ]
    .filter(Boolean)
    .join(' ');
  return suffix ? `${title} ${suffix}` : title;
};

export const renderTabContent = (button: HTMLElement, surface: string, title: string): void => {
  const { count, unread } = tabIndicatorFor(surface);
  const label = document.createElement('span');
  label.className = 'tab-label';
  label.textContent = title;
  const nodes: Node[] = [label];
  if (count !== undefined) {
    const badge = document.createElement('span');
    badge.className = 'tab-count';
    badge.dataset.tabCount = String(count);
    badge.textContent = String(count);
    badge.setAttribute('aria-hidden', 'true');
    nodes.push(badge);
  }
  if (unread !== undefined) {
    const marker = document.createElement('span');
    marker.className = 'tab-unread';
    marker.dataset.tabUnread = String(unread);
    marker.textContent = `•${unread}`;
    marker.setAttribute('aria-hidden', 'true');
    nodes.push(marker);
  }
  button.replaceChildren(...nodes);
  const full = tabTitle(surface, title);
  button.setAttribute('aria-label', full);
  button.title = full;
};

export const subscribeTabIndicators = (listener: () => void): (() => void) => {
  const subscriptions: Array<() => void> = [
    $knowledgeClaims.subscribe(listener),
    $knowledgeContradictions.subscribe(listener),
    $knowledgeAudit.subscribe(listener),
    $memoryFiles.subscribe(listener),
    $contextSections.subscribe(listener),
    $mettaResult.subscribe(listener),
    $artifacts.subscribe(listener),
    $workspaceGraph.subscribe(listener),
    $activity.subscribe(listener),
    $unreadByPane.subscribe(listener),
  ];
  return () => subscriptions.forEach((unsubscribe) => unsubscribe());
};
