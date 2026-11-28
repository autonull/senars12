/**
 * MCP Barrel — Public API for MCP Consolidation
 */

// Core: response helpers + NAR tool bridge
export {
  createMCPResponse,
  formatBeliefsForMCP,
  stringifyMCP,
  jsonContents,
  textContents,
  registerJsonResource,
  ANNOTATIONS,
  zodFromSchema,
  toolAnnotations,
  registerNARRegistryTools,
} from './core';
export type { MCPStructuredContent } from './core';

// Tools: all tool registrations (NAR + Dialogue + Observe)
export {
  registerNARTools,
  registerDialogueTools,
  registerObserveTools,
  type NARToolsOptions,
  type DialogueToolsOptions,
  type ObserveToolsOptions,
} from './tools';

// Resources & Prompts
export {
  registerMCPResources,
  registerMCPPrompts,
  type MCPResourceContext,
} from './resources';

// Jobs: fire-and-forget background jobs
export {
  JobManager,
  type JobStatus,
  type JobRecord,
} from './jobs';