import { discoverTools } from './impls/decorator';
import { ExplainTool } from './impls/ExplainTool';
import { SleepTool } from './impls/SleepTool';
import {
  FIX_PATTERN_MAPPINGS,
  type FixPatternMapping,
  getFixPatternConcepts,
  getFixPatternMapping,
  initializeSelfConcept,
  SELF_CONCEPT_BELIEFS,
} from './impls/self-concept';
import { CoreToolRegistryAdapter, Registry, ToolManager } from './impls/tool-registry';
import {
  type AgentOptions,
  AgentOptionsSchema,
  type ConnectionConfig,
  ConnectionConfigSchema,
} from './schemas';
import { createToolEvent } from './types';

// Type re-exports for TypeScript consumers
export type {
  Tool,
  ToolBudget,
  ToolCapabilities,
  ToolChainResult,
  ToolChainStep,
  ToolContext,
  ToolEvent,
  ToolFilter,
  ToolFn,
  ToolRegistry,
  ToolResult,
  ToolSchema,
  ToolSchemaProperty,
} from './types';
export {
  type AgentOptions,
  AgentOptionsSchema,
  type ConnectionConfig,
  ConnectionConfigSchema,
  CoreToolRegistryAdapter,
  createToolEvent,
  discoverTools,
  ExplainTool,
  FIX_PATTERN_MAPPINGS,
  type FixPatternMapping,
  getFixPatternConcepts,
  getFixPatternMapping,
  initializeSelfConcept,
  Registry,
  SELF_CONCEPT_BELIEFS,
  SleepTool,
  ToolManager,
};
