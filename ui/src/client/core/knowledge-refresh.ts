/**
 * One refresh seam for the sharded Knowledge inspector (TODO36 §4.1).
 * Each surface declares the queries it owns; connection/resync/cognition
 * refresh storms coalesce here instead of six copies of the subscription.
 */
import { send } from './ws-client';

export type KnowledgeQuery =
  | 'claims'
  | 'contradictions'
  | 'audit'
  | 'memory'
  | 'context'
  | 'metta'
  | 'artifacts';

const COMMANDS: Readonly<Record<KnowledgeQuery, Record<string, unknown>>> = {
  claims: { type: 'knowledge.claims' },
  contradictions: { type: 'knowledge.contradictions' },
  audit: { type: 'knowledge.audit' },
  memory: { type: 'memory.list' },
  context: { type: 'context.preview' },
  metta: { type: 'knowledge.metta.query', query: '' },
  artifacts: { type: 'artifacts.list' },
};

export const ALL_KNOWLEDGE_QUERIES: readonly KnowledgeQuery[] = [
  'claims',
  'contradictions',
  'audit',
  'memory',
  'context',
  'artifacts',
  'metta',
];

export function refreshKnowledge(queries: readonly KnowledgeQuery[]): void {
  for (const query of queries) send(COMMANDS[query]);
}
