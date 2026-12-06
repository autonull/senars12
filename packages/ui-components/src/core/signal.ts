import type { Signal, Store, Unsubscribe } from './types.js';

export type { Signal, Store, Unsubscribe } from './types.js';

export function createSignal<T>(initialValue: T): Signal<T> {
  let value = initialValue;
  const subscribers = new Set<(v: T) => void>();

  const signal: Signal<T> = {
    get value(): T {
      return value;
    },
    set value(newValue: T) {
      if (newValue !== value) {
        value = newValue;
        for (const fn of subscribers) {
          fn(value);
        }
      }
    },
    subscribe(fn: (v: T) => void): Unsubscribe {
      subscribers.add(fn);
      return () => subscribers.delete(fn);
    },
    map<U>(fn: (v: T) => U): Signal<U> {
      const derived = createSignal(fn(value));
      const unsub = signal.subscribe((v) => {
        derived.value = fn(v);
      });
      return {
        ...derived,
        subscribe: (fn: (v: U) => void) => {
          const u = derived.subscribe(fn);
          return () => {
            u();
            unsub();
          };
        },
      };
    },
    filter(fn: (v: T) => boolean): Signal<T> {
      const filtered = createSignal(fn(value) ? value : (undefined as T | undefined)!);
      const unsub = signal.subscribe((v) => {
        if (fn(v)) filtered.value = v;
      });
      return {
        ...filtered,
        subscribe: (fn: (v: T) => void) => {
          const u = filtered.subscribe(fn);
          return () => {
            u();
            unsub();
          };
        },
      };
    },
    debounce(ms: number): Signal<T> {
      let timeoutId: ReturnType<typeof setTimeout> | null = null;
      const debounced = createSignal(value);
      const unsub = signal.subscribe((v) => {
        if (timeoutId) clearTimeout(timeoutId);
        timeoutId = setTimeout(() => {
          debounced.value = v;
        }, ms);
      });
      return {
        ...debounced,
        subscribe: (fn: (v: T) => void) => {
          const u = debounced.subscribe(fn);
          return () => {
            u();
            unsub();
            if (timeoutId) clearTimeout(timeoutId);
          };
        },
      };
    },
    distinct(): Signal<T> {
      let lastValue = value;
      const distinct = createSignal(value);
      const unsub = signal.subscribe((v) => {
        if (v !== lastValue) {
          lastValue = v;
          distinct.value = v;
        }
      });
      return {
        ...distinct,
        subscribe: (fn: (v: T) => void) => {
          const u = distinct.subscribe(fn);
          return () => {
            u();
            unsub();
          };
        },
      };
    },
  };

  return signal;
}

export function state<T>(initial: T): {
  readonly value: Signal<T>;
  set: (v: T) => void;
  update: (fn: (v: T) => T) => void;
} {
  const signal = createSignal(initial);
  return {
    get value(): Signal<T> {
      return signal;
    },
    set(v: T) {
      signal.value = v;
    },
    update(fn: (v: T) => T) {
      signal.value = fn(signal.value);
    },
  };
}

export function derived<T>(fn: () => T): Signal<T>;
export function derived<T, D extends unknown[]>(
  deps: Signal<D[number]>[],
  fn: (...values: D) => T
): Signal<T>;
export function derived<T>(
  depsOrFn: (() => T) | Signal<unknown>[],
  fn?: (...values: unknown[]) => T
): Signal<T> {
  if (typeof depsOrFn === 'function') {
    const initial = depsOrFn();
    const signal = createSignal(initial);
    const compute = () => {
      signal.value = depsOrFn();
    };
    compute();
    return {
      ...signal,
      subscribe: (listener: (v: T) => void) => {
        const unsub = signal.subscribe(listener);
        return () => {
          unsub();
        };
      },
    };
  } else {
    const deps = depsOrFn as Signal<unknown>[];
    const initial = fn!(...deps.map((d) => d.value));
    const signal = createSignal(initial);
    const unsubs = deps.map((dep) =>
      dep.subscribe(() => {
        signal.value = fn!(...deps.map((d) => d.value));
      })
    );
    return {
      ...signal,
      subscribe: (listener: (v: T) => void) => {
        const unsub = signal.subscribe(listener);
        return () => {
          unsub();
          for (const u of unsubs) u();
        };
      },
    };
  }
}

export function createStore<TShape extends Record<string, unknown>>(
  initial: TShape
): Store<TShape> {
  const stateSignal = createSignal(initial);
  const actions: Record<string, (...args: unknown[]) => void> = {};

  return {
    state: stateSignal,
    actions,
    select<U>(selector: (s: TShape) => U): Signal<U> {
      return derived(() => selector(stateSignal.value));
    },
  };
}

export function addAction<TShape>(
  store: Store<TShape>,
  name: string,
  action: (state: TShape, ...args: unknown[]) => TShape
): void {
  store.actions[name] = (...args: unknown[]) => {
    const currentState = store.state.value;
    const newState = action(currentState, ...args);
    store.state.value = newState;
  };
}

export function batch<T>(fn: () => T): T {
  return fn();
}

export function untracked<T>(fn: () => T): T {
  return fn();
}
