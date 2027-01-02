import { command, type IntentDescriptor, type IntentPayload } from '../framework/intent';
import { capabilityGate } from './capabilities';
import { eventBus } from './events';
import { surfaceRegistry } from '../framework/surface';
import { workspaceRenderers } from './workspace-renderer';
import { $activeRenderer } from './store';

export const overlayCommands = (): IntentDescriptor[] =>
  surfaceRegistry.ids
    .filter((id) => {
      const surface = surfaceRegistry.get(id);
      return (
        surface &&
        surface.placement === 'overlay' &&
        !(surface.presentation as { hiddenInPalette?: boolean } | undefined)?.hiddenInPalette &&
        surface.id !== 'palette'
      );
    })
    .map((id): IntentDescriptor => {
      const surface = surfaceRegistry.get(id)!;
      const gate = surface.capability;
      return command(
        `overlay.${surface.id}`,
        surface.title,
        'Open',
        (args: IntentPayload) =>
          eventBus.emit('overlay:open', {
            id: surface.id,
            ...(args as { ref?: string; anchor?: HTMLElement } | undefined),
          }),
        {
          available: gate ? () => capabilityGate(gate as any) : undefined,
          keywords: `overlay panel open ${surface.id}`,
        }
      );
    });

export const rendererCommands = (): IntentDescriptor[] =>
  workspaceRenderers().map(
    (renderer): IntentDescriptor =>
      command(
        `renderer.${renderer.id}`,
        `Switch to ${renderer.label}`,
        'View',
        () => {
          $activeRenderer.set(renderer.id);
        },
        {
          available: () => {
            const caps = renderer.capabilities();
            const cap = caps.requiredCapability;
            return !cap || capabilityGate(cap as any);
          },
          disabledReason: renderer.capabilities().requiredCapability
            ? `Requires the ${renderer.capabilities().requiredCapability} capability`
            : undefined,
          capability: renderer.capabilities().requiredCapability as any,
          undo: 'ui',
          keywords: `renderer view mode ${renderer.id}`,
        }
      )
  );
