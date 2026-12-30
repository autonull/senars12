/**
 * WorkspaceLayout — the one serialisable layout AST every host renders.
 * Compositions remain authoring data; `compileComposition` turns them into
 * pane/tabs/split/grid nodes with stable ids.
 */
import type { Cell, Composition, ViewSeed } from './composition.js';
import { cellAreaNames, layoutOf } from './layout.js';

export interface PaneLayout {
  readonly kind: 'pane';
  readonly id: string;
  readonly surface: string;
  readonly config?: unknown;
  /** Per-view scope id carried from the composition cell (`view-id` on the surface). */
  readonly viewId?: string;
  /** Initial scope seed carried from the composition cell. */
  readonly view?: ViewSeed;
}

export interface TabsLayout {
  readonly kind: 'tabs';
  readonly id: string;
  readonly active: string;
  readonly children: readonly WorkspaceLayout[];
}

export interface SplitLayout {
  readonly kind: 'split';
  readonly id: string;
  readonly direction: 'row' | 'column';
  readonly sizes: readonly number[];
  readonly children: readonly WorkspaceLayout[];
}

export interface GridLayout {
  readonly kind: 'grid';
  readonly id: string;
  readonly columns: string;
  readonly rows: string;
  readonly areas: string;
  readonly children: Readonly<Record<string, WorkspaceLayout>>;
}

export type WorkspaceLayout = PaneLayout | TabsLayout | SplitLayout | GridLayout;

interface GridMatrix {
  readonly rows: readonly (readonly string[])[];
  readonly columns: string;
  readonly rowTracks: string;
  readonly columnTracks: readonly string[];
  readonly rowTrackList: readonly string[];
}

const splitTracks = (value: string): string[] => {
  const tracks: string[] = [];
  let depth = 0;
  let current = '';
  for (const char of value.trim()) {
    if (char === '(') depth += 1;
    if (char === ')') depth = Math.max(0, depth - 1);
    if (/\s/.test(char) && depth === 0) {
      if (current) tracks.push(current);
      current = '';
      continue;
    }
    current += char;
  }
  if (current) tracks.push(current);
  return tracks;
};

const trackWeight = (track: string): number => {
  const fr = track.match(/([\d.]+)fr/);
  if (fr) return Math.max(Number(fr[1]), 0.01);
  const px = track.match(/([\d.]+)px/);
  if (px) return Math.max(Number(px[1]) / 1000, 0.05);
  return 1;
};

const trackWeights = (tracks: readonly string[]): number[] => tracks.map(trackWeight);

const parseMatrix = (areas: string): string[][] => {
  const rows: string[][] = [];
  const rowPattern = /"([^"]*)"/g;
  let match: RegExpExecArray | null;
  while ((match = rowPattern.exec(areas)) !== null) {
    rows.push(match[1]!.trim().split(/\s+/).filter(Boolean));
  }
  return rows.length > 0 ? rows : [['a']];
};

const matrixOf = (template: ReturnType<typeof layoutOf>): GridMatrix => ({
  rows: parseMatrix(template.areas),
  columns: template.columns,
  rowTracks: template.rows,
  columnTracks: splitTracks(template.columns),
  rowTrackList: splitTracks(template.rows),
});

const uniqueKeys = (matrix: readonly (readonly string[])[]): string[] => [
  ...new Set(matrix.flat()),
];

const firstPaneId = (layout: WorkspaceLayout): string => {
  if (layout.kind === 'pane') return layout.id;
  if (layout.kind === 'tabs') return layout.active || firstPaneId(layout.children[0]!);
  if (layout.kind === 'split') return firstPaneId(layout.children[0]!);
  return firstPaneId(Object.values(layout.children)[0]!);
};

/** Every pane node in layout order. */
export const workspaceLayoutPanes = (
  layout: WorkspaceLayout,
  out: PaneLayout[] = []
): PaneLayout[] => {
  if (layout.kind === 'pane') out.push(layout);
  else if (layout.kind === 'grid') {
    for (const child of Object.values(layout.children)) workspaceLayoutPanes(child, out);
  } else for (const child of layout.children) workspaceLayoutPanes(child, out);
  return out;
};

export const workspaceLayoutHasGrid = (layout: WorkspaceLayout): boolean => {
  if (layout.kind === 'grid') return true;
  if (layout.kind === 'pane') return false;
  return layout.children.some(workspaceLayoutHasGrid);
};

/** Flatten an AST to panes for mobile/tab hosts and tests. */
export const flattenWorkspaceLayout = (layout: WorkspaceLayout): readonly PaneLayout[] =>
  workspaceLayoutPanes(layout);

interface CompileContext {
  readonly scope: string;
  readonly ids: Set<string>;
}

const uniqueId = (context: CompileContext, base: string): string => {
  let id = base;
  let suffix = 2;
  while (context.ids.has(id)) id = `${base}-${suffix++}`;
  context.ids.add(id);
  return id;
};

const compileCell = (cell: Cell, area: string, context: CompileContext): WorkspaceLayout => {
  if ('surface' in cell) {
    const id = uniqueId(context, `${context.scope}/${area}:${cell.surface}`);
    return {
      kind: 'pane',
      id,
      surface: cell.surface,
      ...(cell.viewId ? { viewId: cell.viewId } : {}),
      ...(cell.view ? { view: cell.view } : {}),
    };
  }
  return compileCompositionNode(cell.composition, context, `${context.scope}/${area}`);
};

const groupAreaCells = (
  composition: Composition,
  areas: readonly string[],
  context: CompileContext
): Map<string, WorkspaceLayout> => {
  const grouped = new Map<string, WorkspaceLayout[]>();
  composition.cells.forEach((cell, index) => {
    const area = areas[index] ?? 'a';
    const compiled = compileCell(cell, area, context);
    const list = grouped.get(area);
    if (list) list.push(compiled);
    else grouped.set(area, [compiled]);
  });
  const result = new Map<string, WorkspaceLayout>();
  for (const [area, nodes] of grouped) {
    if (nodes.length === 1) {
      result.set(area, nodes[0]!);
      continue;
    }
    const children = nodes;
    const tabsId = uniqueId(context, `${context.scope}/${area}:tabs`);
    result.set(area, {
      kind: 'tabs',
      id: tabsId,
      active: firstPaneId(children[0]!),
      children,
    });
  }
  return result;
};

const compileRegion = (
  matrix: readonly (readonly string[])[],
  rowStart: number,
  rowEnd: number,
  colStart: number,
  colEnd: number,
  template: GridMatrix,
  areaNodes: ReadonlyMap<string, WorkspaceLayout>,
  context: CompileContext,
  nodePrefix: string
): WorkspaceLayout => {
  const region = matrix.slice(rowStart, rowEnd).map((row) => row.slice(colStart, colEnd));
  const keys = uniqueKeys(region);
  if (keys.length === 1) return areaNodes.get(keys[0]!)!;

  // A vertical cut splits columns side by side.
  for (let cut = colStart + 1; cut < colEnd; cut++) {
    const leftKeys = new Set(
      matrix.slice(rowStart, rowEnd).flatMap((row) => row.slice(colStart, cut))
    );
    const rightKeys = new Set(
      matrix.slice(rowStart, rowEnd).flatMap((row) => row.slice(cut, colEnd))
    );
    const overlap = [...leftKeys].some((key) => rightKeys.has(key));
    if (overlap || leftKeys.size === 0 || rightKeys.size === 0) continue;
    const left = compileRegion(
      matrix,
      rowStart,
      rowEnd,
      colStart,
      cut,
      template,
      areaNodes,
      context,
      `${nodePrefix}.l`
    );
    const right = compileRegion(
      matrix,
      rowStart,
      rowEnd,
      cut,
      colEnd,
      template,
      areaNodes,
      context,
      `${nodePrefix}.r`
    );
    const weights = trackWeights(template.columnTracks.slice(colStart, cut));
    const otherWeights = trackWeights(template.columnTracks.slice(cut, colEnd));
    const leftSize = weights.reduce((a, b) => a + b, 0) || 1;
    const rightSize = otherWeights.reduce((a, b) => a + b, 0) || 1;
    return {
      kind: 'split',
      id: uniqueId(context, `${nodePrefix}:row`),
      direction: 'row',
      sizes: [leftSize, rightSize],
      children: [left, right],
    };
  }

  // A horizontal cut splits rows top to bottom.
  for (let cut = rowStart + 1; cut < rowEnd; cut++) {
    const topKeys = new Set(matrix.slice(rowStart, cut).flatMap((row) => row.slice(colStart, colEnd)));
    const bottomKeys = new Set(
      matrix.slice(cut, rowEnd).flatMap((row) => row.slice(colStart, colEnd))
    );
    const overlap = [...topKeys].some((key) => bottomKeys.has(key));
    if (overlap || topKeys.size === 0 || bottomKeys.size === 0) continue;
    const top = compileRegion(
      matrix,
      rowStart,
      cut,
      colStart,
      colEnd,
      template,
      areaNodes,
      context,
      `${nodePrefix}.t`
    );
    const bottom = compileRegion(
      matrix,
      cut,
      rowEnd,
      colStart,
      colEnd,
      template,
      areaNodes,
      context,
      `${nodePrefix}.b`
    );
    const topSize =
      trackWeights(template.rowTrackList.slice(rowStart, cut)).reduce((a, b) => a + b, 0) || 1;
    const bottomSize =
      trackWeights(template.rowTrackList.slice(cut, rowEnd)).reduce((a, b) => a + b, 0) || 1;
    return {
      kind: 'split',
      id: uniqueId(context, `${nodePrefix}:column`),
      direction: 'column',
      sizes: [topSize, bottomSize],
      children: [top, bottom],
    };
  }

  const children: Record<string, WorkspaceLayout> = {};
  for (const key of keys) children[key] = areaNodes.get(key)!;
  return {
    kind: 'grid',
    id: uniqueId(context, `${nodePrefix}:grid`),
    columns: template.columnTracks.slice(colStart, colEnd).join(' '),
    rows: template.rowTrackList.slice(rowStart, rowEnd).join(' '),
    areas: region.map((row) => `"${row.join(' ')}"`).join(' '),
    children,
  };
};

const compileCompositionNode = (
  composition: Composition,
  context: CompileContext,
  scope = composition.id
): WorkspaceLayout => {
  const childContext: CompileContext = { scope, ids: context.ids };
  if (composition.cells.length === 1) {
    return compileCell(composition.cells[0]!, 'a', childContext);
  }
  const template = layoutOf(composition);
  const matrix = matrixOf(template);
  const areaNames = cellAreaNames(composition.cells);
  const areaNodes = groupAreaCells(composition, areaNames, childContext);
  const keys = uniqueKeys(matrix.rows);
  // A template cell may name an area only present in the cells list.
  for (const key of keys) {
    if (!areaNodes.has(key)) {
      const fallback = [...areaNodes.values()][0];
      if (fallback) areaNodes.set(key, fallback);
    }
  }
  if (composition.layout === 'grid') {
    const children: Record<string, WorkspaceLayout> = {};
    for (const key of keys) children[key] = areaNodes.get(key)!;
    return {
      kind: 'grid',
      id: uniqueId(childContext, `${scope}:grid`),
      columns: template.columns,
      rows: template.rows,
      areas: template.areas,
      children,
    };
  }
  const layout = compileRegion(
    matrix.rows,
    0,
    matrix.rows.length,
    0,
    matrix.rows[0]!.length,
    matrix,
    areaNodes,
    childContext,
    `${scope}`
  );
  return layout;
};

/** Compile a Composition into the runtime layout AST. */
export const compileComposition = (composition: Composition): WorkspaceLayout => {
  const ids = new Set<string>();
  return compileCompositionNode(composition, { scope: composition.id, ids });
};

/** Stable JSON serializer for the layout AST. */
export const serializeWorkspaceLayout = (layout: WorkspaceLayout): string =>
  JSON.stringify(layout);

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const isString = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

/** Validate an unknown value as a WorkspaceLayout AST. */
export const isWorkspaceLayout = (value: unknown): value is WorkspaceLayout => {
  if (!isRecord(value) || !isString(value.id) || !isString(value.kind)) return false;
  switch (value.kind) {
    case 'pane':
      return isString(value.surface);
    case 'tabs':
      return (
        isString(value.active) &&
        Array.isArray(value.children) &&
        value.children.length > 0 &&
        value.children.every(isWorkspaceLayout)
      );
    case 'split':
      return (
        (value.direction === 'row' || value.direction === 'column') &&
        Array.isArray(value.sizes) &&
        value.sizes.every((n) => typeof n === 'number' && Number.isFinite(n) && n > 0) &&
        Array.isArray(value.children) &&
        value.children.length > 0 &&
        value.sizes.length === value.children.length &&
        value.children.every(isWorkspaceLayout)
      );
    case 'grid':
      return (
        isString(value.columns) &&
        isString(value.rows) &&
        isString(value.areas) &&
        isRecord(value.children) &&
        Object.values(value.children).length > 0 &&
        Object.values(value.children).every(isWorkspaceLayout)
      );
    default:
      return false;
  }
};

/** Parse a serialized AST, returning undefined when invalid. */
export const parseWorkspaceLayout = (serialized: string): WorkspaceLayout | undefined => {
  try {
    const parsed: unknown = JSON.parse(serialized);
    return isWorkspaceLayout(parsed) ? parsed : undefined;
  } catch {
    return undefined;
  }
};
