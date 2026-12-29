/**
 * One lifecycle/activation contract for surfaces. A host marks a surface
 * active/visible; the surface registers suspend/resume callbacks for rAF,
 * WebGL, observers and polling. The effective state is active && visible.
 */

export interface SurfaceVisibility {
  readonly active: boolean;
  readonly visible: boolean;
  readonly running: boolean;
}

export interface SurfaceSuspender {
  suspend(): void;
  resume(): void;
}

export interface ActivationController {
  readonly visibility: SurfaceVisibility;
  setActive(active: boolean): void;
  setVisible(visible: boolean): void;
  register(suspender: SurfaceSuspender): () => void;
  subscribe(listener: (visibility: SurfaceVisibility) => void): () => void;
  dispose(): void;
}

export function createActivationController(
  initial: { active?: boolean; visible?: boolean } = {}
): ActivationController {
  let active = initial.active ?? true;
  let visible = initial.visible ?? true;
  let disposed = false;
  const suspenders = new Set<SurfaceSuspender>();
  const listeners = new Set<(visibility: SurfaceVisibility) => void>();

  const snapshot = (): SurfaceVisibility => ({ active, visible, running: active && visible });

  const apply = (nextRunning: boolean, previousRunning: boolean): void => {
    if (nextRunning === previousRunning) return;
    for (const suspender of suspenders) {
      if (nextRunning) suspender.resume();
      else suspender.suspend();
    }
  };

  const notify = (): void => {
    const visibility = snapshot();
    for (const listener of listeners) listener(visibility);
  };

  return {
    get visibility() {
      return snapshot();
    },
    setActive(next) {
      if (disposed || next === active) return;
      const previous = active && visible;
      active = next;
      apply(active && visible, previous);
      notify();
    },
    setVisible(next) {
      if (disposed || next === visible) return;
      const previous = active && visible;
      visible = next;
      apply(active && visible, previous);
      notify();
    },
    register(suspender) {
      if (disposed) return () => {};
      suspenders.add(suspender);
      if (!(active && visible)) suspender.suspend();
      return () => suspenders.delete(suspender);
    },
    subscribe(listener) {
      if (disposed) return () => {};
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      for (const suspender of suspenders) suspender.suspend();
      suspenders.clear();
      listeners.clear();
    },
  };
}

/** A surface that accepts visibility hints from whichever layout host mounts it. */
export interface SurfaceActivityTarget extends HTMLElement {
  setSurfaceActivity?(active: boolean, visible: boolean): void;
}

/** Deliver a host visibility hint to a mounted surface through the one contract. */
export const applySurfaceActivity = (
  element: Element,
  active: boolean,
  visible: boolean
): void => {
  const target = element as SurfaceActivityTarget;
  if (typeof target.setSurfaceActivity === 'function') {
    target.setSurfaceActivity(active, visible);
    return;
  }
  element.dispatchEvent(
    new CustomEvent('surface-activity', {
      detail: { active, visible },
      bubbles: false,
      composed: false,
    })
  );
};
