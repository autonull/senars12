declare module '*.css';
declare module '*.css?inline' {
  const content: string;
  export default content;
}

declare module 'spacegraphjs' {
  export function createSpaceGraph(container: HTMLElement, options: any): Promise<any>;
  export const SpaceGraph: any;
}

declare module 'spacegraphjs/SpaceGraph' {
  export function createSpaceGraph(container: HTMLElement, options: any): Promise<any>;
  export const SpaceGraph: any;
}

declare module 'spacegraphjs/a11y/AccessibilityLayer' {
  export interface AccessibleItem {
    id: string;
    label: string;
    kind?: string;
    status?: string;
    interactive?: boolean;
  }
  export interface AccessibleEdge {
    id: string;
    source: string;
    target: string;
    kind?: string;
    label?: string;
  }
  export interface AccessibilityLayerOptions {
    label?: string;
    edgeLabel?: string;
    onSelect?: (id: string) => void;
    onEscape?: () => void;
  }
  export class AccessibilityLayer {
    constructor(container: HTMLElement, options?: AccessibilityLayerOptions);
    setItems(items: readonly AccessibleItem[]): void;
    setEdges(edges: readonly AccessibleEdge[]): void;
    setSelected(ids: string | readonly string[] | null): void;
    focus(id?: string): void;
    announce(message: string): void;
    dispose(): void;
    readonly items: readonly AccessibleItem[];
    readonly edges: readonly AccessibleEdge[];
    readonly selected: readonly string[];
    readonly currentId: string | undefined;
  }
}

declare module 'spacegraphjs/plugins/MinimapPlugin' {
  export class MinimapPlugin {
    constructor(options: any);
  }
}

declare module 'spacegraphjs/plugins/LODPlugin' {
  export class LODPlugin {
    constructor(options: any);
  }
}

declare module 'spacegraphjs/plugins/mermaid/MermaidPlugin' {
  export class MermaidPlugin {
    constructor(options: any);
  }
  export function injectMermaidStyles(): void;
}

declare module 'spacegraphjs/plugins/ZoomBandsPlugin' {
  export class ZoomBandsPlugin {
    constructor(options?: any);
  }
}

declare module 'spacegraphjs/plugins/ZoomUIPlugin' {
  export class ZoomUIPlugin {
    constructor(options?: any);
  }
}


declare module '@spacegraphjs/turn-map' {
  export function createTurnMapPlugin(options?: any): any;
  export const turnMap: any;
  export function buildTurnRenderModel(graph: any, turn: any, options?: any): any;
}

declare module '@spacegraphjs/svg-renderer' {
  export class InlineGraph {
    constructor(container: HTMLElement, options?: any);
    setModel(model: any): void;
    destroy(): void;
    dispose(): void;
  }
}

declare module '@spacegraphjs/shared/types' {
  export interface GraphViewData {
    nodes: Array<{ id: string; label?: string; x?: number; y?: number; data?: any }>;
    edges: Array<{ source: string; target: string; type?: string; data?: any }>;
    activeTurn?: string;
    turns?: string[];
  }
}
