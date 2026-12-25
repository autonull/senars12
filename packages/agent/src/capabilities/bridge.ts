import { execFile } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, relative, resolve } from 'node:path';
import { promisify } from 'node:util';
import { ExecutionCapabilityError, type CapabilityBridge } from '@senars/capability';
import type { ToolRegistry } from '@senars/motor';
import { ApprovalService } from '../ApprovalService';

const execFileAsync = promisify(execFile);
const COMMAND_NAME = /^[A-Za-z0-9_.-]+$/;

export interface WorkspaceBridgeOptions {
  readonly workspaceRoot: string;
  readonly tools?: ToolRegistry;
  readonly send?: (message: string) => Promise<unknown>;
  readonly exec?: (command: string, args: string[]) => Promise<unknown>;
  readonly approval?: ApprovalService;
  readonly now?: () => number;
}

export interface WorkspaceExecOptions {
  readonly workspaceRoot: string;
  readonly timeoutMs?: number;
  readonly maxOutputChars?: number;
}

const contained = (root: string, target: string): string => {
  const resolved = resolve(root, target);
  const rel = relative(resolve(root), resolved);
  if (rel.startsWith('..') || rel.includes('\0')) {
    throw new ExecutionCapabilityError('workspace.path-escape');
  }
  return resolved;
};

/** Workspace-scoped command execution; callers must gate it through approval. */
export function createWorkspaceExec(options: WorkspaceExecOptions): (command: string, args: string[]) => Promise<string> {
  const root = resolve(options.workspaceRoot);
  const timeoutMs = options.timeoutMs ?? 180_000;
  const maxOutputChars = options.maxOutputChars ?? 100_000;
  return async (command: string, args: string[]) => {
    if (!COMMAND_NAME.test(command)) {
      throw new ExecutionCapabilityError('exec');
    }
    const { stdout } = await execFileAsync(command, args, {
      cwd: root,
      timeout: timeoutMs,
      maxBuffer: maxOutputChars,
      shell: false,
      windowsHide: true,
    });
    return stdout.slice(0, maxOutputChars);
  };
}

/** Explicit, allowlisted host capabilities for workspace components. */
export function createWorkspaceBridge(options: WorkspaceBridgeOptions): CapabilityBridge {
  const root = resolve(options.workspaceRoot);
  const exec = options.exec
    ? async (command: string, args: string[]) => {
        if (!options.approval) throw new ExecutionCapabilityError('exec');
        const verdict = await options.approval.requestApproval({
          action: 'exec',
          payload: JSON.stringify({ command, args }),
          risk: 'high',
        });
        if (!verdict.approved) throw new ExecutionCapabilityError('exec');
        return options.exec?.(command, args);
      }
    : undefined;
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
    exec,
  };
}
