import { eventBus } from './events';
import { OverlayHost } from './overlay-host';
import { overlays } from './overlay-registry';
import { mountTestApi } from './store';

/** Attach the one shell-side overlay host to the shared event bus. */
export function mountOverlayWiring(): { host: OverlayHost; dispose(): void } {
  const host = new OverlayHost();
  const subs = [
    eventBus.on('overlay:open', ({ id, ref, anchor }) => host.open(id, { ref, anchor })),
    eventBus.on('overlay:close', ({ id }) => host.close(id)),
    eventBus.on('overlay:pin', ({ id, pinned }) => host.manager.setPinned(id, pinned)),
    eventBus.on('overlay:pin-toggle', () => {
      const top = host.manager.stack().at(-1);
      if (top) host.manager.setPinned(top, !host.manager.pinned().includes(top));
    }),
    eventBus.on('overlay:minimize', ({ id, minimize }) =>
      minimize ? host.minimize(id) : host.restore(id)
    ),
    eventBus.on('overlay:maximize', ({ id, maximize }) =>
      maximize ? host.maximize(id) : host.unmaximize(id)
    ),
    eventBus.on('overlay:cascade', ({ offset }) => host.cascade(offset)),
    eventBus.on('overlay:tile', () => host.tile()),
  ];
  mountTestApi('overlays', {
    open: (id: string, ref?: string) => host.open(id, { ref }),
    close: (id?: string) => host.close(id),
    isOpen: (id: string) => host.isOpen(id),
    stack: () => host.stack(),
    pinned: () => host.manager.pinned(),
    descriptors: () => overlays(),
  });
  return {
    host,
    dispose(): void {
      for (const unsubscribe of subs) unsubscribe();
      host.dispose();
    },
  };
}
