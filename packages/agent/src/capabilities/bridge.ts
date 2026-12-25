import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { ExecutionCapabilityError, type CapabilityBridge } from '@senars/capability';
import type { ToolRegistry } from '@senars/motor';

export interface WorkspaceBridgeOptions {
  readonly workspaceRoot: string;
  readonly tools?: ToolRegistry;
  readonly send?: (message: string) => Promise<unknown>;
  readonly exec?: (command: string, args: string[]) => Promise<unknown>;
  readonly now?: () => number;
}

const contained = (root: string, target: string): string => {
  const resolved = resolve(root, target);
  const rel = relative(resolve(root), resolved);
  if (rel.startsWith('..') || rel.includes('\0')) {
    throw new ExecutionCapabilityError('workspace.path-escape');
  }
  return resolved;
};

/** Explicit, allowlisted host capabilities for workspace components. */
export function createWorkspaceBridge(options: WorkspaceBridgeOptions): CapabilityBridge {
  const root = resolve(options.workspaceRoot);
  return {
    now: options.now ?? (() => Date.now()),
    readFile: async (path: string) => readFile(contained(root, path), 'utf8'),
    writeFile: async (path: string, content: string) => {
      const target = contained(root, path);
      await mkdir(dirname(target), { recursive: true });
      await writeFile(target, content, 'utf8');
    },
    callTool: options.tools
      ? async (name: string, args: Record<string, unknown>) => {
          const spec = options.tools?.get(name);
          if (!spec) throw new ExecutionCapabilityError(`tool:${name}`);
          return options.tools?.execute(name, args);
        }
      : undefined,
    send: options.send,
    exec: options.exec,
  };
}
