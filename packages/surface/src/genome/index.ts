/**
 * Genome — schema-driven code generation pipeline.
 *
 * One Zod declaration → TS type, log codec, MCP tool, elicitation form, fuzzer, doc table.
 * Totality types make a new event without a consumer a compile error.
 */

import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { SenarsError } from '@senars/errors/senars-error';
import { IdRegistry } from '@senars/util/registry';
import { z } from 'zod';
import { generateArtifacts } from './generators';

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

/** Genome registry using IdRegistry for id-based lookup. */
export class GenomeRegistry extends IdRegistry<GenomeSchema> {
  private outputDir: string;

  constructor(outputDir: string = './generated') {
    super();
    this.outputDir = outputDir;
  }

  /** Register a schema. */
  override register(schema: GenomeSchema): void {
    super.register(schema);
  }

  /** Get a schema. */
  override get(id: string): GenomeSchema | undefined {
    return super.get(id);
  }

  /** Get all schemas. */
  override getAll(): GenomeSchema[] {
    return super.getAll();
  }

  /** Generate all artifacts for a schema. */
  async generate(id: string): Promise<GeneratedArtifacts> {
    const schema = this.get(id);
    if (!schema)
      throw new SenarsError(`Schema not found: ${id}`, 'OPERATION_ERROR', { schemaId: id });

    const artifacts = generateArtifacts(schema);

    // Write to disk
    await this.writeArtifacts(schema.id, artifacts);

    return artifacts;
  }

  /** Generate all artifacts for all schemas. */
  async generateAll(): Promise<Map<string, GeneratedArtifacts>> {
    const results = new Map<string, GeneratedArtifacts>();
    for (const schema of this.getAll()) {
      results.set(schema.id, await this.generate(schema.id));
    }
    return results;
  }

  /** Write artifacts to disk. */
  private async writeArtifacts(id: string, artifacts: GeneratedArtifacts): Promise<void> {
    const dir = resolve(this.outputDir, id);
    await mkdir(dir, { recursive: true });

    await Promise.all([
      writeFile(resolve(dir, `${id}.types.ts`), artifacts.tsType, 'utf-8'),
      writeFile(resolve(dir, `${id}.log-codec.ts`), artifacts.logCodec, 'utf-8'),
      writeFile(resolve(dir, `${id}.mcp-tool.ts`), artifacts.mcpTool, 'utf-8'),
      writeFile(resolve(dir, `${id}.elicitation.json`), artifacts.elicitationForm, 'utf-8'),
      writeFile(resolve(dir, `${id}.fuzzer.test.ts`), artifacts.fuzzer, 'utf-8'),
      writeFile(resolve(dir, `${id}.md`), artifacts.docTable, 'utf-8'),
      writeFile(
        resolve(dir, `${id}.json-schema.json`),
        JSON.stringify(artifacts.jsonSchema, null, 2),
        'utf-8'
      ),
    ]);
  }
}

/** Create a genome registry. */
export function createGenomeRegistry(outputDir?: string): GenomeRegistry {
  return new GenomeRegistry(outputDir);
}
