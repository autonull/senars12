/** Composer slash-command dispatch over the parity table. */
import { isBuiltinLens } from '../../shared/lens-schema';
import { dispatchCommand } from './commands';
import { clearDocumentEntries } from './document';
import { eventBus } from './events';
import { SLASH_COMMAND_PARITY, slashParityFor, type SlashParityStatus } from './slash-parity';
import { $activeLens, $chatMessages, $config } from './store';

export interface SlashDispatchResult {
  readonly handled: boolean;
  readonly ok?: boolean;
  readonly status?: SlashParityStatus;
  readonly message?: string;
}

export const SLASH_SUGGESTIONS = SLASH_COMMAND_PARITY.filter(
  (entry) => entry.status === 'UI-wired' || entry.status === 'protocol-ready'
).map((entry) => ({
  id: entry.command,
  label: `${entry.usage} — ${entry.description}`,
}));

const parseValue = (text: string): unknown => {
  if (text === 'true') return true;
  if (text === 'false') return false;
  if (text === 'null') return null;
  const numeric = Number(text);
  if (text !== '' && Number.isFinite(numeric)) return numeric;
  return text;
};

const setNested = (target: Record<string, unknown>, path: string[], value: unknown): void => {
  const [head, ...rest] = path;
  if (!head) return;
  if (rest.length === 0) {
    target[head] = value;
    return;
  }
  const current = target[head];
  const next =
    typeof current === 'object' && current !== null && !Array.isArray(current)
      ? { ...(current as Record<string, unknown>) }
      : {};
  setNested(next, rest, value);
  target[head] = next;
};

const focusSurface = (surface: string): boolean =>
  dispatchCommand('workspace.focus-surface', { surface });

const runReasoning = (mode: 'belief' | 'goal' | 'question', term: string): SlashDispatchResult => {
  if (!term) return { handled: true, ok: false, message: 'Usage: provide a term after the command.' };
  const ok = dispatchCommand('reasoning.submit', { term, mode });
  return ok
    ? { handled: true, ok: true }
    : {
        handled: true,
        ok: false,
        message: 'Enable Reasoning and connect to a reasoning engine with submit capability.',
      };
};

export function dispatchSlashCommand(input: string): SlashDispatchResult {
  const trimmed = input.trim();
  if (!trimmed.startsWith('/')) return { handled: false };
  const match = trimmed.match(/^(\S+)(?:\s+([\s\S]*))?$/);
  const command = match?.[1] ?? trimmed;
  const rest = (match?.[2] ?? '').trim();
  const parity = slashParityFor(command);
  if (!parity) {
    return { handled: true, ok: false, status: 'missing probe', message: `Unknown slash command: ${command}` };
  }
  if (parity.status === 'CLI-only' || parity.status === 'missing probe') {
    return {
      handled: true,
      ok: false,
      status: parity.status,
      message: `${command} is ${parity.status}: ${parity.reason ?? 'no Workspace handler is wired.'}`,
    };
  }
  if (parity.status === 'protocol-ready' && command !== '/drive' && command !== '/lm-switch') {
    return {
      handled: true,
      ok: false,
      status: parity.status,
      message: `${command} is protocol-ready but not wired to a slash command yet: ${parity.reason ?? 'use the matching Workspace surface.'}`,
    };
  }
  switch (command) {
    case '/lens': {
      if (!isBuiltinLens(rest)) {
        return { handled: true, ok: false, status: 'UI-wired', message: 'Usage: /lens belief|goal|contradiction' };
      }
      $activeLens.set(rest);
      return { handled: true, ok: true, status: 'UI-wired' };
    }
    case '/focus': {
      if (!rest) return { handled: true, ok: false, status: 'UI-wired', message: 'Usage: /focus <term>' };
      eventBus.emit('graph:node-select', { id: rest });
      return { handled: true, ok: true, status: 'UI-wired' };
    }
    case '/config': {
      const [key, ...valueParts] = rest.split(/\s+/);
      if (!key || valueParts.length === 0) {
        return { handled: true, ok: false, status: 'UI-wired', message: 'Usage: /config <key> <value>' };
      }
      const next = structuredClone($config.get()) as Record<string, unknown>;
      setNested(next, key.split('.'), parseValue(valueParts.join(' ')));
      $config.set(next as never);
      return { handled: true, ok: true, status: 'UI-wired' };
    }
    case '/clear': {
      $chatMessages.set([]);
      clearDocumentEntries();
      return { handled: true, ok: true, status: 'UI-wired' };
    }
    case '/help': {
      const ok = dispatchCommand('overlay.palette');
      return ok ? { handled: true, ok: true, status: 'UI-wired' } : { handled: true, ok: false, message: 'Palette is unavailable.' };
    }
    case '/believe':
      return runReasoning('belief', rest);
    case '/ask':
      return runReasoning('question', rest);
    case '/goal':
      return runReasoning('goal', rest);
    case '/run':
    case '/derive': {
      const ok = dispatchCommand('reasoning.run');
      return ok
        ? { handled: true, ok: true, status: 'UI-wired' }
        : { handled: true, ok: false, status: 'UI-wired', message: 'Enable Reasoning and connect to a runnable engine.' };
    }
    case '/drives':
      return focusSurface('s-drive-inspector')
        ? { handled: true, ok: true, status: 'UI-wired' }
        : { handled: true, ok: false, status: 'UI-wired', message: 'Drive inspector surface could not be focused.' };
    case '/drive': {
      focusSurface('s-drive-inspector');
      return {
        handled: true,
        ok: true,
        status: 'protocol-ready',
        message: parity.reason,
      };
    }
    case '/lm-status':
      return dispatchCommand('overlay.provider')
        ? { handled: true, ok: true, status: 'UI-wired' }
        : { handled: true, ok: false, status: 'UI-wired', message: 'Provider overlay is unavailable.' };
    case '/lm-switch': {
      dispatchCommand('overlay.provider');
      return { handled: true, ok: true, status: 'protocol-ready', message: parity.reason };
    }
    case '/logic': {
      const operation = rest.split(/\s+/)[0];
      if (operation && ['prove', 'model', 'counterexample', 'check', 'convert'].includes(operation)) {
        dispatchCommand(`logic.${operation}`);
      }
      focusSurface('lazy-logic-workbench');
      return { handled: true, ok: true, status: 'UI-wired' };
    }
    default: {
      if (parity.uiCommand) {
        const args = parity.surface ? { surface: parity.surface } : {};
        const ok = dispatchCommand(parity.uiCommand, args);
        if (!ok) {
          return { handled: true, ok: false, status: parity.status, message: `${command} could not run: ${parity.reason ?? 'handler unavailable.'}` };
        }
        if (parity.surface && parity.uiCommand !== 'workspace.focus-surface') {
          focusSurface(parity.surface);
        }
        return { handled: true, ok: true, status: parity.status };
      }
      return { handled: true, ok: false, status: parity.status, message: `${command} has no slash handler in Workspace.` };
    }
  }
}
