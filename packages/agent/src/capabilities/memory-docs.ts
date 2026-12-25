import type { Dirent } from 'node:fs';
import { mkdir, readdir, readFile, rename, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { adaptiveDefaults } from '@senars/config/adaptive';

export interface MemoryFile {
  readonly path: string;
  readonly chars: number;
  readonly content: string;
}

export interface MemoryProjection {
  readonly content: string;
  readonly files: readonly MemoryFile[];
  readonly usedChars: number;
  readonly remainingChars: number;
  readonly maxChars: number;
  readonly overflow: boolean;
  readonly omittedPaths: readonly string[];
}

export interface MemoryDocsOptions {
  readonly dir?: string;
  readonly maxChars?: number;
}

/** Code points, not UTF-16 code units (upstream uses `len(str)`). */
export const codePoints = (value: string): number => Array.from(value).length;

const decodeUtf8 = (bytes: Uint8Array): string =>
  new TextDecoder('utf-8', { fatal: false }).decode(bytes).trim();

const isExcluded = (path: string): boolean =>
  path.split(/[\\/]/).some((segment) => segment.startsWith('_'));

const assertInside = (root: string, path: string): string => {
  const target = resolve(root, path);
  const rel = relative(root, target);
  if (!rel || rel.startsWith('..') || isExcluded(rel) || rel.includes('\0')) {
    throw new Error(`Invalid memory path '${path}'`);
  }
  return target;
};

/** Deterministic, budgeted `memory/` projection over plain text documents. */
export class MemoryDocs {
  readonly root: string;
  readonly #dir: string;
  readonly #maxChars: number;

  constructor(workspaceRoot: string, options: MemoryDocsOptions = {}) {
    this.root = resolve(workspaceRoot);
    this.#dir = options.dir ?? adaptiveDefaults.memory.dir;
    this.#maxChars = options.maxChars ?? adaptiveDefaults.memory.maxChars;
    if (isExcluded(this.#dir)) throw new Error(`Invalid memory directory '${this.#dir}'`);
  }

  private memoryRoot(): string {
    return resolve(this.root, this.#dir);
  }

  private async enumerate(dir: string, prefix = ''): Promise<string[]> {
    let entries: Dirent<string>[];
    try {
      entries = await readdir(dir, { withFileTypes: true, encoding: 'utf8' });
    } catch {
      return [];
    }
    const paths: string[] = [];
    for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.name.startsWith('_')) continue;
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (entry.isDirectory()) paths.push(...(await this.enumerate(join(dir, entry.name), rel)));
      else if (entry.isFile()) paths.push(rel);
    }
    return paths;
  }

  async list(): Promise<MemoryFile[]> {
    const paths = await this.enumerate(this.memoryRoot());
    const files: MemoryFile[] = [];
    for (const path of paths) {
      const content = decodeUtf8(await readFile(join(this.memoryRoot(), path)));
      files.push({ path, chars: codePoints(content), content });
    }
    return files;
  }

  async read(path: string): Promise<string | undefined> {
    let target: string;
    try {
      target = assertInside(this.memoryRoot(), path);
    } catch {
      return undefined;
    }
    try {
      return decodeUtf8(await readFile(target));
    } catch {
      return undefined;
    }
  }

  async write(path: string, content: string): Promise<MemoryFile> {
    const target = assertInside(this.memoryRoot(), path);
    await mkdir(dirname(target), { recursive: true });
    const tmp = `${target}.tmp-${process.pid}-${Date.now()}`;
    await writeFile(tmp, content, 'utf8');
    await rename(tmp, target);
    return { path, chars: codePoints(content), content };
  }

  /** Includes contents under budget; otherwise paths only with overflow reported. */
  async project(): Promise<MemoryProjection> {
    const files = await this.list();
    const header = (used: number, remaining: number): string =>
      `[MEMORY: ${used} chars used, ${remaining} chars remaining]`;
    const used = files.reduce((sum, f) => sum + f.chars, 0);
    if (used <= this.#maxChars) {
      const body = files.map((f) => `## ${f.path}\n${f.content ?? ''}`).join('\n\n');
      const content = body ? `${header(used, this.#maxChars - used)}\n\n${body}` : header(0, this.#maxChars);
      return {
        content,
        files,
        usedChars: codePoints(content),
        remainingChars: Math.max(0, this.#maxChars - used),
        maxChars: this.#maxChars,
        overflow: false,
        omittedPaths: [],
      };
    }
    const paths = files.map((f) => `- ${f.path}`).join('\n');
    const content = `[MEMORY: budget ${this.#maxChars} exceeded by ${used - this.#maxChars} chars; paths only]\n${paths}`;
    return {
      content,
      files,
      usedChars: codePoints(content),
      remainingChars: 0,
      maxChars: this.#maxChars,
      overflow: true,
      omittedPaths: files.map((f) => f.path),
    };
  }
}
