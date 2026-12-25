import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { MemoryDocs } from '@senars/agent/capabilities';

describe('MemoryDocs (P3)', () => {
  let root: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'senars-memory-'));
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('enumerates sorted documents, excludes underscore segments, trims UTF-8 and counts code points', async () => {
    await mkdir(join(root, 'memory', 'nested'), { recursive: true });
    await mkdir(join(root, 'memory', '_draft'), { recursive: true });
    await writeFile(join(root, 'memory', 'b.txt'), '  beta  \n');
    await writeFile(join(root, 'memory', 'a.txt'), '😀');
    await writeFile(join(root, 'memory', 'nested', 'c.txt'), 'gamma');
    await writeFile(join(root, 'memory', '_hidden.txt'), 'secret');
    await writeFile(join(root, 'memory', '_draft', 'd.txt'), 'secret');

    const docs = new MemoryDocs(root);
    expect((await docs.list()).map((f) => f.path)).toEqual(['a.txt', 'b.txt', 'nested/c.txt']);
    const list = await docs.list();
    expect(list[0]?.chars).toBe(1);
    expect(list[1]?.content).toBe('beta');
    expect(await docs.read('_hidden.txt')).toBeUndefined();
  });

  it('projects contents with a remaining-char header under budget and paths only on overflow', async () => {
    const docs = new MemoryDocs(root, { maxChars: 80 });
    await docs.write('a.md', 'hello 😀');
    const under = await docs.project();
    expect(under.overflow).toBe(false);
    expect(under.content).toContain('chars remaining');
    expect(under.content).toContain('hello 😀');
    expect(under.remainingChars).toBeGreaterThan(0);

    await docs.write('b.md', 'x'.repeat(120));
    const over = await docs.project();
    expect(over.overflow).toBe(true);
    expect(over.remainingChars).toBe(0);
    expect(over.maxChars).toBe(80);
    expect(over.content).toContain('- a.md');
    expect(over.content).not.toContain('x'.repeat(120));
    expect(over.omittedPaths).toEqual(['a.md', 'b.md']);
  });

  it('contains writes inside the memory directory and rejects underscore paths', async () => {
    const docs = new MemoryDocs(root);
    await expect(docs.write('../outside.txt', 'bad')).rejects.toThrow(/Invalid memory path/);
    await expect(docs.write('_private.txt', 'bad')).rejects.toThrow(/Invalid memory path/);
    await docs.write('notes/todo.md', 'buy milk');
    expect(await docs.read('notes/todo.md')).toBe('buy milk');
  });
});
