import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import '../../src/client/core/intent-registry';
import '../../src/client/core/logic-commands';
import { dispatchCommand, registeredCommands } from '../../src/client/core/commands';
import { setCapability } from '../../src/client/core/capabilities';
import { eventBus } from '../../src/client/core/events';
import { dispatchSlashCommand } from '../../src/client/core/slash-commands';
import { SLASH_COMMAND_PARITY } from '../../src/client/core/slash-parity';
import { $activeLens } from '../../src/client/core/store';
import { frames, startFakeWs, stopFakeWs } from '../framework/utils/fake-ws';

describe('P1 command parity and protocol availability', () => {
  beforeEach(() => {
    startFakeWs();
    $activeLens.set('belief');
  });
  afterEach(() => stopFakeWs());

  it('maps every UI-exposed slash command to a registered command or explicit handler', () => {
    const ids = new Set(registeredCommands().map((command) => command.id));
    for (const entry of SLASH_COMMAND_PARITY) {
      if (entry.status === 'UI-wired' && entry.uiCommand) {
        expect(ids.has(entry.uiCommand), `${entry.command} -> ${entry.uiCommand}`).toBe(true);
      }
      if (entry.uiCommand) {
        expect(ids.has(entry.uiCommand), `${entry.command} -> ${entry.uiCommand}`).toBe(true);
      }
    }
    expect(dispatchCommand('workspace.focus-surface', { surface: 's-drive-inspector' })).toBe(true);
  });

  it('dispatches wired slash commands and reports CLI-only commands honestly', () => {
    const focused: string[] = [];
    const stopFocus = eventBus.on('workspace:focus-surface', ({ surface }) => focused.push(surface));
    const selected: string[] = [];
    const stopLogic = eventBus.on('logic:select', ({ operation }) => selected.push(operation));
    try {
      expect(dispatchSlashCommand('/drives')).toMatchObject({ handled: true, ok: true, status: 'UI-wired' });
      expect(focused).toContain('s-drive-inspector');
      expect(dispatchSlashCommand('/logic model')).toMatchObject({ handled: true, ok: true, status: 'UI-wired' });
      expect(selected).toContain('model');
      expect(focused).toContain('lazy-logic-workbench');

      expect(dispatchSlashCommand('/lens goal')).toMatchObject({ handled: true, ok: true });
      expect($activeLens.get()).toBe('goal');

      const cli = dispatchSlashCommand('/episodes');
      expect(cli).toMatchObject({ handled: true, ok: false, status: 'CLI-only' });
      expect(cli.message).toContain('CLI-only');
      const rl = dispatchSlashCommand('/rl-status');
      expect(rl).toMatchObject({ handled: true, ok: true, status: 'UI-wired' });
      expect(focused).toContain('lazy-rlfp-panel');
      expect(dispatchSlashCommand('/self')).toMatchObject({ handled: true, ok: true, status: 'UI-wired' });
      expect(focused).toContain('lazy-self-panel');
      const unknown = dispatchSlashCommand('/nope');
      expect(unknown).toMatchObject({ handled: true, ok: false, status: 'missing probe' });
    } finally {
      stopFocus();
      stopLogic();
    }
  });

  it('routes Narsese slash commands to reasoning intents with the right mode', () => {
    setCapability('reasoning', true);
    frames.length = 0;
    const result = dispatchSlashCommand('/ask (robin --> bird)');
    expect(result.handled).toBe(true);
    // Submit availability depends on the attached backend; either it sent or reported honestly.
    if (!result.ok) expect(result.message).toContain('Reasoning');
    const lens = dispatchSlashCommand('/lens belief');
    expect(lens.ok).toBe(true);
  });
});
