import { beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/components/workspace-switcher';
import { $focus, $urlState, $workspace, hydrateFromUrl } from '../../src/client/core/store';
import {
  WORKSPACES,
  workspaceAppFor,
  workspaceForApp,
  workspaceHref,
} from '../../src/client/core/workspaces';
import { focus } from '../../src/client/framework/coordinates';
import { $focusStack } from '../../src/client/kernel/state';

describe('three workspaces and shared focus', () => {
  beforeEach(() => {
    window.location.hash = '';
    $focusStack.reset();
    $urlState.set({ lens: 'belief' });
    $workspace.set('work');
  });

  it('maps existing apps onto the three workspaces', () => {
    expect(WORKSPACES.map((w) => w.id)).toEqual(['work', 'knowledge', 'operate']);
    expect(workspaceForApp('ask')).toBe('work');
    expect(workspaceForApp('hud')).toBe('work');
    expect(workspaceForApp('explore')).toBe('knowledge');
    expect(workspaceForApp('notebook')).toBe('knowledge');
    expect(workspaceForApp('console')).toBe('operate');
    expect(workspaceForApp('studio')).toBe('operate');
    expect(workspaceAppFor('knowledge', 'explore')).toBe('explore');
    expect(workspaceAppFor('operate', 'ask')).toBe('console');
  });

  it('preserves the shared-focus hash when switching workspaces', () => {
    window.location.hash = 'focus=robin%20--%3E%20bird&demo=1';
    expect(workspaceHref('knowledge', 'ask')).toBe(
      '/apps/explore/#focus=robin%20--%3E%20bird&demo=1'
    );
  });

  it('renders accessible workspace tabs with one active selection', async () => {
    const el = document.createElement('s-workspace-switcher');
    el.setAttribute('app-id', 'ask');
    document.body.appendChild(el);
    await el.updateComplete;
    const tabs = el.shadowRoot?.querySelectorAll('a[role="tab"]');
    expect(tabs?.length).toBe(3);
    expect(tabs?.[0]?.getAttribute('aria-selected')).toBe('true');
    expect(tabs?.[1]?.getAttribute('href')).toContain('/apps/explore/');
    expect(tabs?.[2]?.getAttribute('href')).toContain('/apps/console/');
    el.remove();
  });

  it('mirrors shared focus into the URL and restores it from a deep link', () => {
    $focusStack.set(focus.concept('(robin-->bird)'));
    expect($urlState.get().focus).toBe('(robin-->bird)');

    $focusStack.reset();
    window.location.hash = 'focus=(bird-->animal)';
    hydrateFromUrl();
    expect($focus.get()).toEqual(focus.concept('(bird-->animal)'));
  });
});
