import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildCompletion, completionWords } from '@senars/bin/commands/completion';
import { commandManifest } from '@senars/bin/commands/manifest';

const PATHS = ['run', 'serve', 'serve mcp', 'demo', 'demo imagine', 'demo list', 'completion'];

describe('completion generator (R21: wired from the live registry)', () => {
  it('groups top-level words and per-group subwords', () => {
    const { tops, subs } = completionWords(PATHS);
    expect(tops).toEqual(['completion', 'demo', 'run', 'serve']);
    expect(subs.get('serve')).toEqual(['mcp']);
    expect([...(subs.get('demo') ?? [])].sort()).toEqual(['imagine', 'list']);
  });

  it('bash script completes commands, groups, and global flags', () => {
    const script = buildCompletion('bash', PATHS);
    expect(script).toContain('complete -F _senars senars');
    expect(script).toContain('demo) COMPREPLY=( $(compgen -W "imagine list"');
    expect(script).toContain('--verbose');
  });

  it('zsh and fish scripts carry the same words', () => {
    expect(buildCompletion('zsh', PATHS)).toContain('#compdef senars');
    expect(buildCompletion('zsh', PATHS)).toContain("'imagine' 'list'");
    expect(buildCompletion('fish', PATHS)).toContain('__fish_seen_subcommand_from demo');
  });

  it('rejects unknown shells', () => {
    expect(() => buildCompletion('tcsh', PATHS)).toThrow('unknown shell');
  });
});

describe('command manifest (R23/R21)', () => {
  it('registers only real commands', () => {
    expect(commandManifest.map((e) => e.name)).toEqual([
      'setup',
      'run',
      'bot',
      'serve',
      'logic',
      'demo',
      'doctor',
      'config',
      'memory',
      'model',
      'edge',
      'observe',
      'completion',
    ]);
  });

  it('every modulePath is an explicit .js file that exists as source', () => {
    for (const entry of commandManifest) {
      expect(entry.modulePath.endsWith('.js'), entry.modulePath).toBe(true);
      const src = join(process.cwd(), 'packages/bin/src', entry.modulePath.slice(2).replace(/\.js$/, '.ts'));
      expect(existsSync(src), src).toBe(true);
    }
  });
});
