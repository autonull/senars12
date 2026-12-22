/**
 * Genome Types — schema definitions and generated artifact shapes.
 */

import { z } from 'zod';

/** Genome schema definition. */
export interface GenomeSchema {
  /** Unique schema id. */
  id: string;
  /** Schema name. */
  name: string;
  /** Schema description. */
  description?: string;
  /** Zod schema for validation. */
  schema: z.ZodTypeAny;
  /** Schema version. */
  version?: string;
  /** Tags for categorization. */
  tags?: string[];
  /** MCP tool configuration. */
  mcpTool?: MCPToolConfig;
  /** Elicitation form configuration. */
  elicitation?: ElicitationConfig;
}

/** MCP tool configuration. */
export interface MCPToolConfig {
  /** Tool name. */
  name: string;
  /** Tool description. */
  description: string;
  /** Handler function name. */
  handler: string;
}

/** Elicitation form configuration. */
export interface ElicitationConfig {
  /** Form title. */
  title: string;
  /** Form description. */
  description: string;
}

/** Generated artifacts for a schema. */
export interface GeneratedArtifacts {
  /** TypeScript type definition. */
  tsType: string;
  /** Log codec (encode/decode). */
  logCodec: string;
  /** MCP tool registration. */
  mcpTool: string;
  /** Elicitation form (HTML/JSON). */
  elicitationForm: string;
  /** Fuzzer test. */
  fuzzer: string;
  /** Documentation table (Markdown). */
  docTable: string;
  /** JSON Schema. */
  jsonSchema: object;
}

