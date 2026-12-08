import { basename, resolve } from 'node:path';
import { envStr } from '@senars/config';
import { stopwatch } from '@senars/util/async';
import { truncateBytes } from '@senars/util/text';
import { tool, type ToolSet } from 'ai';
import { z } from 'zod';
import { containsPath } from '@senars/capability/wasi-sandbox';
import { runProcess } from './proc';

export function shellAllowlistFromEnv(env: string | undefined): string[] {
  return (env ?? '')
    .split(',')
    .map((c) => c.trim())
    .filter(Boolean);
}

export interface CodeExecDeps {
  /** Opt-in: when false (default) no tools are returned. */
  enabled?: boolean;
  /** Command allow-list; defaults to the SHELL_ALLOWLIST env var (comma-separated). Empty denies all. */
  allowlist?: string[];
  workspaceRoot?: string;
  maxTimeout?: number;
  maxOutputBytes?: number;
  /** WASI sandbox grants: wasm modules/paths the sandboxed tool may read. */
  wasiAllowedPaths?: string[];
  wasiTimeoutMs?: number;
}

const deny = (reason: string) => ({
  error: reason,
  exitCode: -1,
  stdout: '',
  stderr: '',
  duration: 0,
  truncated: false,
});

function createShellTool(
  deps: Required<
    Pick<CodeExecDeps, 'allowlist' | 'workspaceRoot' | 'maxTimeout' | 'maxOutputBytes'>
  >
) {
  return tool({
    description:
      'Execute an allow-listed command in a subprocess. Scoped to the workspace directory. No shell access.',
    inputSchema: z.strictObject({
      command: z.string().describe('Command to execute (e.g., "node", "python3", "ls")'),
      args: z.array(z.string()).optional().default([]).describe('Command arguments'),
      cwd: z.string().optional().describe('Working directory relative to workspace root'),
      timeout: z
        .number()
        .min(1000)
        .max(deps.maxTimeout)
        .optional()
        .default(30_000)
        .describe('Timeout in ms'),
    }),
    execute: async ({ command, args = [], cwd, timeout = 30_000 }) => {
      const commandName = basename(command);
      if (!deps.allowlist.includes(command) && !deps.allowlist.includes(commandName)) {
        return deny(
          `Command '${command}' is not allow-listed. Set SHELL_ALLOWLIST (comma-separated) to grant access.`
        );
      }
      const execCwd = resolve(deps.workspaceRoot, cwd ?? '.');
      if (!containsPath(deps.workspaceRoot, execCwd)) {
        return deny(`Working directory must be within workspace: ${deps.workspaceRoot}`);
      }

      const elapsed = stopwatch();
      const result = await runProcess(command, args, {
        cwd: execCwd,
        timeoutMs: timeout,
        maxOutputBytes: deps.maxOutputBytes,
      });
      return {
        exitCode: result.code,
        stdout: result.stdout,
        stderr: result.stderr,
        duration: elapsed(),
        truncated: result.truncated,
      };
    },
  });
}

function createWasiTool(
  deps: Required<Pick<CodeExecDeps, 'wasiAllowedPaths' | 'wasiTimeoutMs' | 'maxOutputBytes'>>
) {
  return tool({
    description:
      'Execute a WASM module in a WASI sandbox. No host FS or network access unless explicitly granted via capability tokens (allowedPaths).',
    inputSchema: z.strictObject({
      wasmPath: z.string().describe('Path to the .wasm module, relative to the workspace root'),
      args: z.array(z.string()).optional().default([]).describe('Module arguments'),
      timeout: z
        .number()
        .min(1000)
        .max(deps.wasiTimeoutMs)
        .optional()
        .default(30_000)
        .describe('Timeout in ms'),
    }),
    execute: async ({ wasmPath, args = [], timeout = 30_000 }) => {
      const { createWasmModuleSandbox } = await import('@senars/capability/wasi-sandbox');
      const elapsed = stopwatch();
      try {
        const result = await createWasmModuleSandbox({
          wasmPath,
          allowedPaths: deps.wasiAllowedPaths,
          args,
          timeoutMs: timeout,
        });
        const clip = (s: string) => truncateBytes(s, deps.maxOutputBytes);
        const out = clip(result.stdout);
        const errOut = clip(result.stderr);
        return {
          exitCode: result.exitCode,
          stdout: out.text,
          stderr: errOut.text,
          truncated: out.truncated || errOut.truncated,
          duration: elapsed(),
        };
      } catch (err) {
        const error = String(err);
        return { ...deny(error), duration: elapsed() };
      }
    },
  });
}

export function createCodeExecTools(deps: CodeExecDeps = {}): ToolSet {
  if (!deps.enabled) return {};
  const allowlist = deps.allowlist ?? shellAllowlistFromEnv(envStr('SHELL_ALLOWLIST'));
  const shellDeps = {
    allowlist,
    workspaceRoot: deps.workspaceRoot || process.cwd(),
    maxTimeout: deps.maxTimeout ?? 120_000,
    maxOutputBytes: deps.maxOutputBytes ?? 65_536,
  };
  const wasiDeps = {
    wasiAllowedPaths: deps.wasiAllowedPaths ?? [],
    wasiTimeoutMs: deps.maxTimeout ?? 120_000,
    maxOutputBytes: shellDeps.maxOutputBytes,
  };
  return {
    code_exec: createShellTool(shellDeps),
    code_exec_wasi: createWasiTool(wasiDeps),
  };
}
