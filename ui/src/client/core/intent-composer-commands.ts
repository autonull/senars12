import { command, type IntentDescriptor, type IntentPayload } from '../framework/intent';
import { availableComposerModes, type ComposerMode, DEFAULT_COMPOSER_MODE } from './composer-modes';
import { $capabilities } from './capabilities';
import { eventBus } from './events';

export const composerModeCommands = (): IntentDescriptor[] =>
  availableComposerModes($capabilities.get()).map(
    (mode): IntentDescriptor =>
      command(
        `composer.mode.${mode.id}`,
        `Composer: ${mode.label}`,
        'Compose',
        () => eventBus.emit('composer:mode', { mode: mode.id }),
        {
          available: () =>
            availableComposerModes($capabilities.get()).some((m) => m.id === mode.id),
          keywords: `composer mode ${mode.id} ${mode.label}`,
        }
      )
  );

export const composerPrefillCmd = command(
  'composer.prefill',
  'Prefill composer',
  'Compose',
  (args: IntentPayload) =>
    eventBus.emit('composer:prefill', {
      content: String((args as any).content ?? ''),
      mode: String((args as any).mode ?? ''),
      refs: ((args as any).refs as string[] | undefined) ?? [],
      submit: Boolean((args as any).submit),
    }),
  {
    parse: (args: IntentPayload) => ({
      content: String((args as any).content ?? ''),
      mode: String((args as any).mode ?? ''),
      refs: ((args as any).refs as string[] | undefined) ?? [],
      submit: Boolean((args as any).submit),
    }),
    paletteHidden: true,
  }
);
