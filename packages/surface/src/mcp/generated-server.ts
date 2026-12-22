/**
 * Generated MCP Server — schema-driven MCP server with dual-era support.
 *
 * Handles are log references; long checks return task handles; forms from schemas.
 * Replaces mock + legacy server (parity-gated).
 */

import { createGenomeRegistry, type GenomeRegistry, type GenomeSchema } from '../genome/index';
import { createProfileRegistry, PROFILE_KINDS, type ProfileArtifact } from '@senars/profiles/index';
import type {
  CallToolParams,
  GetPromptParams,
  InitializeParams,
  InitializeResult,
  JSONSchemaProperty,
  ListPromptsParams,
  ListPromptsResult,
  ListResourcesParams,
  ListResourcesResult,
  ListToolsParams,
  ListToolsResult,
  MCPCapabilities,
  MCPPrompt,
  MCPPromptResult,
  MCPResource,
  MCPServer,
  MCPServerConfig,
  MCPTask,
  MCPTool,
  MCPToolResult,
  MCPTransportConfig,
  ReadResourceParams,
  ReadResourceResult,
} from './types';
import { createTaskHandle } from './tasks';
import { zodToJSONSchema, zodTypeToJSONSchemaProperty } from './zod-json-schema';
import { registerCoreTools } from './core-tools';

/** Generated MCP server config. */
export interface GeneratedMCPServerConfig extends MCPServerConfig {
  /** Genome registry. */
  genome?: GenomeRegistry;
  /** Profile registry. */
  profiles?: ProfileRegistry;
  /** Enable generated tools. */
  enableGeneratedTools: boolean;
  /** Enable schema elicitation. */
  enableElicitation: boolean;
  /** Log reference prefix. */
  logRefPrefix: string;
}

/** Profile registry interface (structural adapter over profile artifacts). */
export interface ProfileRegistry {
  getAll(): ProfileArtifact[];
  get(kind: string): ProfileArtifact | undefined;
  toJSONSchema(kind: string): object;
}

/** Generated MCP server. */
export class GeneratedMCPServer {
  /** Server configuration (readable by core-tool registration). */
  readonly config: GeneratedMCPServerConfig;
  /** Underlying MCP server (readable by core-tool registration). */
  readonly server: MCPServer;
  private genome: GenomeRegistry;
  private profiles: ProfileRegistry;
  /** Log references by URI (readable by core-tool registration). */
  readonly logReferences: Map<string, unknown> = new Map();

  constructor(config: GeneratedMCPServerConfig) {
    this.config = config;
    this.genome = config.genome ?? createGenomeRegistry();
    this.profiles = config.profiles ?? createProfileRegistry();
    this.server = {
      config: config,
      tools: new Map(),
      resources: new Map(),
      prompts: new Map(),
      tasks: new Map(),
    };

    this.initialize();
  }

  /** Initialize server with generated tools. */
  private initialize(): void {
    // Register core tools
    registerCoreTools(this);

    // Register generated tools from genome
    if (this.config.enableGeneratedTools) {
      this.registerGeneratedTools();
    }

    // Register profile tools
    this.registerProfileTools();

    // Register resources
    this.registerResources();

    // Register prompts
    this.registerPrompts();
  }

  /** Register generated tools from genome. */
  private registerGeneratedTools(): void {
    for (const schema of this.genome.getAll()) {
      if (schema.mcpTool) {
        // No implementation is loaded for genome-declared tools: the
        // handler validates arguments and records a log reference, then
        // reports that nothing was executed — it never claims success
        // for work that did not happen.
        this.registerTool({
          name: schema.mcpTool.name,
          description: schema.mcpTool.description,
          inputSchema: zodToJSONSchema(schema.schema),
          handler: async (args: Record<string, unknown>) => {
            const result = schema.schema.safeParse(args);
            if (!result.success) {
              return {
                content: [{ type: 'text', text: `Validation error: ${result.error.message}` }],
                isError: true,
              };
            }

            // Store as log reference for audit, then refuse honestly:
            // arguments validated, but no tool implementation exists here.
            const logRef = `${this.config.logRefPrefix}:${schema.id}:${Date.now()}`;
            this.logReferences.set(logRef, result.data);

            return {
              content: [
                {
                  type: 'text',
                  text: `Tool '${schema.mcpTool?.name}' was validated and logged (${logRef}) but not executed: no implementation is loaded for this generated tool.`,
                },
              ],
              isError: true,
            };
          },
        });
      }
    }
  }

  /** Register profile tools. */
  private registerProfileTools(): void {
    // Profile list
    this.registerTool({
      name: 'profile.list',
      description: 'List available profiles',
      inputSchema: { type: 'object', properties: {}, required: [] },
      handler: async () => {
        const profiles = this.profiles.getAll();
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(
                profiles.map((p) => ({
                  kind: p.id,
                  name: p.name,
                  description: p.description,
                  requiresLM: p.requiresLM,
                }))
              ),
            },
          ],
        };
      },
    });

    const PROFILE_KINDS_ARRAY = [...PROFILE_KINDS] as string[];

    // Profile get
    this.registerTool({
      name: 'profile.get',
      description: 'Get profile configuration',
      inputSchema: {
        type: 'object',
        properties: { kind: { type: 'string', enum: PROFILE_KINDS_ARRAY } },
        required: ['kind'],
      },
      handler: async (args: Record<string, unknown>) => {
        const kind = args.kind as string;
        const profile = this.profiles.get(kind);
        if (!profile) {
          return { content: [{ type: 'text', text: `Profile not found: ${kind}` }], isError: true };
        }
        return { content: [{ type: 'text', text: JSON.stringify(profile) }] };
      },
    });

    // Profile schema
    this.registerTool({
      name: 'profile.schema',
      description: 'Get profile JSON schema',
      inputSchema: {
        type: 'object',
        properties: { kind: { type: 'string', enum: PROFILE_KINDS_ARRAY } },
        required: ['kind'],
      },
      handler: async (args: Record<string, unknown>) => {
        const kind = args.kind as string;
        const schema = this.profiles.toJSONSchema(kind);
        return { content: [{ type: 'text', text: JSON.stringify(schema, null, 2) }] };
      },
    });

    // Profile create env
    this.registerTool({
      name: 'profile.create-env',
      description: 'Create Env from profile',
      inputSchema: {
        type: 'object',
        properties: {
          kind: { type: 'string', enum: PROFILE_KINDS_ARRAY },
          overrides: { type: 'object' },
        },
        required: ['kind'],
      },
      handler: async (args: Record<string, unknown>) => {
        const kind = args.kind as string;
        const overrides = args.overrides as Record<string, unknown> | undefined;
        const profile = this.profiles.get(kind);
        if (!profile) {
          return { content: [{ type: 'text', text: `Profile not found: ${kind}` }], isError: true };
        }

        // Return env config as JSON
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ kind: profile.id, ...profile.budget, ...overrides }),
            },
          ],
        };
      },
    });
  }

  /** Register resources. */
  private registerResources(): void {
    // Schema resources
    for (const schema of this.genome.getAll()) {
      this.registerResource({
        uri: `schema://${schema.id}`,
        name: schema.name,
        description: schema.description ?? `Schema: ${schema.name}`,
        mimeType: 'application/json',
      });
    }

    // Profile resources
    for (const profile of this.profiles.getAll()) {
      this.registerResource({
        uri: `profile://${profile.id}`,
        name: profile.name,
        description: profile.description,
        mimeType: 'application/json',
      });
    }

    // Log reference resources
    this.registerResource({
      uri: 'log://references',
      name: 'Log References',
      description: 'All log references',
      mimeType: 'application/json',
    });
  }

  /** Register prompts. */
  private registerPrompts(): void {
    // Schema elicitation prompt
    if (this.config.enableElicitation) {
      for (const schema of this.genome.getAll()) {
        if (schema.elicitation) {
          this.registerPrompt({
            name: `elicit-${schema.id}`,
            description: `Elicit ${schema.name} data`,
            arguments: this.generatePromptArguments(schema.schema),
            handler: async (args: Record<string, unknown>) => {
              const result = schema.schema.safeParse(args);
              if (!result.success) {
                return {
                  description: `Invalid ${schema.name} data`,
                  messages: [
                    {
                      role: 'user',
                      content: { type: 'text', text: `Validation error: ${result.error.message}` },
                    },
                  ],
                };
              }
              return {
                description: `${schema.name} data elicited`,
                messages: [
                  { role: 'user', content: { type: 'text', text: JSON.stringify(result.data) } },
                ],
              };
            },
          });
        }
      }
    }

    // Profile selection prompt
    this.registerPrompt({
      name: 'select-profile',
      description: 'Select a profile for the session',
      arguments: [{ name: 'kind', description: 'Profile kind', required: true }],
      handler: async (args: Record<string, unknown>) => {
        const kind = args.kind as string;
        const profile = this.profiles.get(kind);
        return {
          description: `Selected profile: ${profile?.name ?? kind}`,
          messages: [
            {
              role: 'system',
              content: { type: 'text', text: `Profile: ${JSON.stringify(profile)}` },
            },
          ],
        };
      },
    });
  }

  /** Generate prompt arguments from schema. */
  private generatePromptArguments(
    zodType: any
  ): Array<{ name: string; description: string; required: boolean }> {
    if (zodType._def?.typeName === 'ZodObject') {
      const shape = zodType.shape as Record<string, any>;
      return Object.entries(shape).map(([key, value]) => ({
        name: key,
        description: `Field ${key}`,
        required: value._def?.typeName !== 'ZodOptional',
      }));
    }
    return [];
  }

  /** Check if tool is long-running. */
  /** @internal readable by core-tool registration. */
  isLongRunningTool(name: string): boolean {
    return name.startsWith('long.') || name.includes('batch') || name.includes('train');
  }

  /** Get the underlying server. */
  getServer(): MCPServer {
    return this.server;
  }

  /** Register a tool. */
  registerTool(tool: MCPTool): void {
    this.server.tools.set(tool.name, tool);
  }

  /** Register a resource. */
  registerResource(resource: MCPResource): void {
    this.server.resources.set(resource.uri, resource);
  }

  /** Register a prompt. */
  registerPrompt(prompt: MCPPrompt): void {
    this.server.prompts.set(prompt.name, prompt);
  }

  /** Create task handle. */
  createTask(tool: string, arguments_: Record<string, unknown>, ttlMs = 300000): MCPTask {
    return createTaskHandle(this.server, tool, arguments_, ttlMs);
  }

  /** Get task. */
  getTask(id: string): MCPTask | undefined {
    return this.server.tasks.get(id);
  }

  /** Update task. */
  updateTask(
    id: string,
    updates: Partial<Pick<MCPTask, 'status' | 'result' | 'error'>>
  ): MCPTask | undefined {
    const task = this.server.tasks.get(id);
    if (!task) return undefined;
    const updated = { ...task, ...updates, updatedAt: Date.now() };
    this.server.tasks.set(id, updated);
    return updated;
  }

  /** Store log reference. */
  storeLogReference(uri: string, data: unknown): void {
    this.logReferences.set(uri, data);
  }

  /** Get log reference. */
  getLogReference(uri: string): unknown | undefined {
    return this.logReferences.get(uri);
  }
}

/** Create generated MCP server. */
export function createGeneratedMCPServer(config: GeneratedMCPServerConfig): GeneratedMCPServer {
  return new GeneratedMCPServer(config);
}
