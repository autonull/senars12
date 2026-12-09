/**
 * MCP Barrel — Public API for MCP Consolidation
 */

export type { MCPStructuredContent } from './core';
// Core: response helpers + NAR tool bridge
export {
  ANNOTATIONS,
  createMCPResponse,
  formatBeliefsForMCP,
  jsonContents,
  registerJsonResource,
  registerNARRegistryTools,
  stringifyMCP,
  textContents,
  toolAnnotations,
  zodFromSchema,
} from './core';
// Federation: coprocessor .sbook sync over MCP (TODO16 P6)
export {
  createFederationContext,
  type FederationToolsContext,
  registerFederationTools,
} from './federation';
// Jobs: fire-and-forget background jobs
export {
  JobManager,
  type JobRecord,
  type JobStatus,
} from './jobs';

// Resources & Prompts
export {
  type MCPResourceContext,
  registerMCPPrompts,
  registerMCPResources,
} from './resources';
// Tools: all tool registrations (NAR + Dialogue + Observe)
export {
  type DialogueToolsOptions,
  type NARToolsOptions,
  type ObserveToolsOptions,
  registerDialogueTools,
  registerNARTools,
  registerObserveTools,
} from './tools';
