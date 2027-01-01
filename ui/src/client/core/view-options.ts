import { atom } from '../kernel/state';

export type ViewDensity = 'comfortable' | 'compact';

export interface ViewOptions {
  readonly density: ViewDensity;
  readonly wrap: boolean;
  readonly grid: boolean;
  readonly fill: boolean;
  readonly legend: boolean;
  readonly sortable: boolean;
  readonly lineNumbers: boolean;
}

export type ViewOptionKey = keyof ViewOptions;

export type ViewOptionControl =
  | { readonly key: ViewOptionKey; readonly label: string; readonly kind: 'toggle' }
  | {
      readonly key: ViewOptionKey;
      readonly label: string;
      readonly kind: 'select';
      readonly options: readonly { readonly value: string; readonly label: string }[];
    };

export const DEFAULT_VIEW_OPTIONS: ViewOptions = {
  density: 'comfortable',
  wrap: true,
  grid: true,
  fill: true,
  legend: true,
  sortable: true,
  lineNumbers: true,
};

export const SHAPE_OPTION_CONTROLS: Readonly<Record<string, readonly ViewOptionControl[]>> = {
  table: [
    { key: 'sortable', label: 'Sortable columns', kind: 'toggle' },
    { key: 'wrap', label: 'Wrap cells', kind: 'toggle' },
    {
      key: 'density',
      label: 'Density',
      kind: 'select',
      options: [
        { value: 'comfortable', label: 'Comfortable' },
        { value: 'compact', label: 'Compact' },
      ],
    },
  ],
  series: [
    { key: 'grid', label: 'Grid lines', kind: 'toggle' },
    { key: 'fill', label: 'Area fill', kind: 'toggle' },
    { key: 'legend', label: 'Legend', kind: 'toggle' },
  ],
  text: [{ key: 'wrap', label: 'Wrap lines', kind: 'toggle' }],
  code: [
    { key: 'lineNumbers', label: 'Line numbers', kind: 'toggle' },
    { key: 'wrap', label: 'Wrap lines', kind: 'toggle' },
  ],
  diff: [{ key: 'wrap', label: 'Wrap lines', kind: 'toggle' }],
  tree: [
    {
      key: 'density',
      label: 'Density',
      kind: 'select',
      options: [
        { value: 'comfortable', label: 'Comfortable' },
        { value: 'compact', label: 'Compact' },
      ],
    },
  ],
};

import { patchWorkspaceState, readWorkspaceState } from './workspace-state';

const STORAGE_KEY = 'senars.view.options';

const loadOptions = (): Record<string, Partial<ViewOptions>> => {
  if (typeof localStorage !== 'undefined') {
    try {
      const parsed: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, Partial<ViewOptions>>;
      }
    } catch (error) {
      console.warn('[view-options] ignoring invalid stored options', error);
    }
  }
  return { ...readWorkspaceState().state.viewOptions };
};

export const $viewOptions = atom<Record<string, Partial<ViewOptions>>>(loadOptions());

const persist = (value: Record<string, Partial<ViewOptions>>): void => {
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    } catch (error) {
      console.warn('[view-options] unable to persist view options', error);
    }
  }
  try {
    patchWorkspaceState({ viewOptions: value });
  } catch (error) {
    console.warn('[view-options] unable to mirror view options into workspace state', error);
  }
};

const SHAPE_DEFAULTS: Readonly<Record<string, Partial<ViewOptions>>> = {
  table: { wrap: true, sortable: true },
  series: { grid: true, fill: true, legend: true },
  text: { wrap: true },
  code: { wrap: false, lineNumbers: true },
  diff: { wrap: false },
};

export const viewOptionsFor = (shape: string): ViewOptions => ({
  ...DEFAULT_VIEW_OPTIONS,
  ...(SHAPE_DEFAULTS[shape] ?? {}),
  ...($viewOptions.get()[shape] ?? {}),
});

export const setViewOption = (shape: string, key: ViewOptionKey, value: ViewOptions[ViewOptionKey]): void => {
  const next = {
    ...$viewOptions.get(),
    [shape]: { ...($viewOptions.get()[shape] ?? {}), [key]: value },
  };
  $viewOptions.set(next);
  persist(next);
};

export const resetViewOptions = (shape?: string): void => {
  if (!shape) {
    $viewOptions.set({});
    persist({});
    return;
  }
  const { [shape]: _removed, ...rest } = $viewOptions.get();
  $viewOptions.set(rest);
  persist(rest);
};

/** Restore per-shape options from URL/workspace state, keeping localStorage as the fallback. */
export const hydrateViewOptions = (options: Record<string, Partial<ViewOptions>>): void => {
  const next = { ...$viewOptions.get(), ...options };
  $viewOptions.set(next);
  persist(next);
};
