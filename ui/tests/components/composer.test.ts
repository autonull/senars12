import { afterEach, describe, expect, it } from 'vitest';
import '../../src/client/components/composer';
import { eventBus } from '../../src/client/core/events';

type ComposerEl = HTMLElement & {
  updateComplete: Promise<unknown>;
  placement: 'docked' | 'floating';
  open(): void;
  close(): void;
};

const mount = async (placement: 'docked' | 'floating') => {
  const el = document.createElement('senars-composer') as ComposerEl;
  el.placement = placement;
  document.body.appendChild(el);
  if (placement === 'floating') el.open();
  await el.updateComplete;
  return el;
};

const type = async (el: ComposerEl, value: string) => {
  const textarea = el.shadowRoot?.querySelector<HTMLTextAreaElement>('textarea');
  if (!textarea) throw new Error('missing textarea');
  textarea.value = value;
  textarea.dispatchEvent(new Event('input'));
  await el.updateComplete;
};

afterEach(() => {
  document.body.innerHTML = '';
});

describe('composer decomposition preview', () => {
  it('shows one chip per extracted segment', async () => {
    const el = await mount('docked');
    await type(el, 'A. What is B?');
    const segments = el.shadowRoot?.querySelectorAll('.segment') ?? [];
    expect(segments).toHaveLength(2);
    expect(segments[0]?.getAttribute('data-kind')).toBe('claim');
    expect(segments[1]?.getAttribute('data-kind')).toBe('question');
  });

  it('hides the preview for a single plain claim', async () => {
    const el = await mount('docked');
    await type(el, 'hello');
    expect(el.shadowRoot?.querySelectorAll('.segment')).toHaveLength(0);
  });

  it('shows a command chip for a slash line', async () => {
    const el = await mount('docked');
    await type(el, '/config reasoning true');
    expect(el.shadowRoot?.querySelector('.segment')?.getAttribute('data-kind')).toBe('command');
  });
});

describe('composer modes', () => {
  it('offers only the language modes under the default composition', async () => {
    const el = await mount('docked');
    const ids = [...(el.shadowRoot?.querySelectorAll('.modes button') ?? [])].map((b) =>
      b.getAttribute('data-mode')
    );
    expect(ids).toContain('ask');
    expect(ids).not.toContain('believe');
    expect(ids).not.toContain('tool');
  });

  it('reshapes the decomposition to the declared mode', async () => {
    const el = await mount('docked');
    el.shadowRoot?.querySelector<HTMLButtonElement>('[data-mode="question"]')?.click();
    await el.updateComplete;
    await type(el, 'Robins are birds.');
    expect(el.shadowRoot?.querySelector('.segment')?.getAttribute('data-kind')).toBe('question');
  });

  it('applies composer:mode events', async () => {
    const el = await mount('docked');
    eventBus.emit('composer:mode', { mode: 'question' });
    await el.updateComplete;
    await type(el, 'Robins are birds.');
    expect(el.shadowRoot?.querySelector('.segment')?.getAttribute('data-kind')).toBe('question');
  });
});

describe('composer placements', () => {
  it('docked renders immediately with the status row; floating is inert until open', async () => {
    const docked = await mount('docked');
    expect(docked.shadowRoot?.querySelector('.bar')).not.toBeNull();
    expect(docked.shadowRoot?.querySelector('.status-row')).not.toBeNull();
    expect(docked.shadowRoot?.querySelector('.composer')).toBeNull();

    const floating = await mount('floating');
    expect(floating.shadowRoot?.querySelector('.composer')).not.toBeNull();
    floating.close();
    await floating.updateComplete;
    expect(floating.shadowRoot?.querySelector('.composer')).toBeNull();
  });

  it('routes composer:focus to docked when both are mounted (one visible response)', async () => {
    const docked = await mount('docked');
    const floating = await mount('floating');
    floating.close();
    await floating.updateComplete;

    eventBus.emit('composer:focus', { refs: ['blk-9'] });
    await docked.updateComplete;
    await floating.updateComplete;

    expect(docked.shadowRoot?.querySelector('.context-title')?.textContent).toContain('blk-9');
    expect(floating.shadowRoot?.querySelector('.composer')).toBeNull();
  });

  it('floating answers composer:focus when no docked instance exists', async () => {
    const floating = await mount('floating');
    floating.close();
    await floating.updateComplete;
    expect(floating.shadowRoot?.querySelector('.composer')).toBeNull();

    eventBus.emit('composer:focus', { refs: ['blk-1'] });
    await floating.updateComplete;
    expect(floating.shadowRoot?.querySelector('.composer')).not.toBeNull();
    expect(floating.shadowRoot?.querySelector('.context-title')?.textContent).toContain('blk-1');
  });

  it('composer:prefill fills the docked composer without opening floating', async () => {
    const docked = await mount('docked');
    const floating = await mount('floating');
    floating.close();
    await floating.updateComplete;

    eventBus.emit('composer:prefill', { content: 'draft text' });
    await docked.updateComplete;
    await floating.updateComplete;

    const textarea = docked.shadowRoot?.querySelector<HTMLTextAreaElement>('textarea');
    expect(textarea?.value).toContain('draft text');
    expect(floating.shadowRoot?.querySelector('.composer')).toBeNull();
  });

  it('composer:open opens only the floating instance', async () => {
    const docked = await mount('docked');
    const floating = await mount('floating');
    floating.close();
    await floating.updateComplete;

    eventBus.emit('composer:open', { position: { x: 40, y: 50 } });
    await floating.updateComplete;

    expect(floating.shadowRoot?.querySelector('.composer')).not.toBeNull();
    expect(docked.shadowRoot?.querySelector('.composer')).toBeNull();
  });
});

describe('composer send', () => {
  it('docked send clears the buffer and stays visible', async () => {
    const el = await mount('docked');
    await type(el, 'hello there');
    el.shadowRoot?.querySelector<HTMLButtonElement>('.send-btn')?.click();
    await el.updateComplete;
    await el.updateComplete;
    const textarea = el.shadowRoot?.querySelector<HTMLTextAreaElement>('textarea');
    expect(textarea?.value).toBe('');
    expect(el.shadowRoot?.querySelector('.bar')).not.toBeNull();
  });

  it('floating send clears the buffer and closes', async () => {
    const el = await mount('floating');
    await type(el, 'hello there');
    el.shadowRoot?.querySelector<HTMLButtonElement>('.send-btn')?.click();
    await el.updateComplete;
    await el.updateComplete;
    expect(el.shadowRoot?.querySelector('.composer')).toBeNull();
  });
});
