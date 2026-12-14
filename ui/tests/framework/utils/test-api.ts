import type { Page } from '@playwright/test';

export class TestApiClient {
  constructor(private page: Page) {}

  async ensureReady() {
    await this.page.waitForFunction(
      () => (window as Record<string, unknown>).__testApi !== undefined,
      { timeout: 10000 }
    );
  }

  async waitForComponentApi(component: string) {
    await this.page.waitForFunction(
      (name: string) =>
        ((window as Record<string, unknown>).__testApi as Record<string, unknown>)?.[name] !==
        undefined,
      component,
      { timeout: 10000 }
    );
  }

  async getGraphNodeCount(): Promise<number> {
    return this.page.evaluate(() => {
      const api = (window as Record<string, unknown>).__testApi as
        | Record<string, unknown>
        | undefined;
      return Number((api?.graph ?? api?.spacegraph)?.getNodeCount?.() ?? 0);
    });
  }

  async getGraphEdgeCount(): Promise<number> {
    return this.page.evaluate(() => {
      const api = (window as Record<string, unknown>).__testApi as
        | Record<string, unknown>
        | undefined;
      return Number((api?.graph ?? api?.spacegraph)?.getEdgeCount?.() ?? 0);
    });
  }

  async getNodeData(nodeId: string): Promise<Record<string, unknown>> {
    return this.page.evaluate((id) => {
      const api = (window as Record<string, unknown>).__testApi as
        | Record<string, unknown>
        | undefined;
      return ((api?.graph ?? api?.spacegraph)?.getNodeData?.(id) ?? {}) as Record<string, unknown>;
    }, nodeId);
  }

  async clickNode(nodeId: string): Promise<void> {
    await this.page.evaluate((id) => {
      const api = (window as Record<string, unknown>).__testApi as
        | Record<string, unknown>
        | undefined;
      (api?.graph ?? api?.spacegraph)?.clickNode?.(id);
    }, nodeId);
  }

  async clickEdge(source: string, target: string): Promise<void> {
    await this.page.evaluate(
      ([s, t]) => {
        const api = (window as Record<string, unknown>).__testApi as
          | Record<string, unknown>
          | undefined;
        (api?.graph ?? api?.spacegraph)?.clickEdge?.(s, t);
      },
      [source, target]
    );
  }

  async getAllNodeIds(): Promise<string[]> {
    return this.page.evaluate(() => {
      const api = (window as Record<string, unknown>).__testApi as
        | Record<string, unknown>
        | undefined;
      return ((api?.graph ?? api?.spacegraph)?.getAllNodeIds?.() ?? []) as string[];
    });
  }

  async getAllEdgeIds(): Promise<string[]> {
    return this.page.evaluate(() => {
      const api = (window as Record<string, unknown>).__testApi as
        | Record<string, unknown>
        | undefined;
      return ((api?.graph ?? api?.spacegraph)?.getAllEdgeIds?.() ?? []) as string[];
    });
  }

  async getAllEdges(): Promise<{ id: string; source: string; target: string }[]> {
    return this.page.evaluate(() => {
      const api = (window as Record<string, unknown>).__testApi as
        | Record<string, unknown>
        | undefined;
      return ((api?.graph ?? api?.spacegraph)?.getAllEdges?.() ?? []) as { id: string; source: string; target: string }[];
    });
  }

  async getEdgeData(source: string, target: string): Promise<Record<string, unknown>> {
    return this.page.evaluate(
      ([s, t]) => {
        const api = (window as Record<string, unknown>).__testApi as
          | Record<string, unknown>
          | undefined;
        return ((api?.graph ?? api?.spacegraph)?.getEdgeData?.(s, t) ?? {}) as Record<string, unknown>;
      },
      [source, target]
    );
  }

  async getWorkingMemoryTerms(): Promise<string[]> {
    return this.page.evaluate(() => {
      const api = (window as Record<string, unknown>).__testApi as
        | Record<string, unknown>
        | undefined;
      return (api?.workingMemory?.getTerms?.() ?? []) as string[];
    });
  }

  async getConnectionState(): Promise<string> {
    return this.page.evaluate(() => {
      const api = (window as Record<string, unknown>).__testApi as
        | Record<string, unknown>
        | undefined;
      return String(api?.connection?.getState?.() ?? 'disconnected');
    });
  }

  async getStoreState(path: string): Promise<string> {
    return this.page.evaluate((p) => {
      const api = (window as Record<string, unknown>).__testApi as
        | Record<string, unknown>
        | undefined;
      const val = api?.store?.getState?.(p);
      // Use JSON.stringify for objects/arrays, String for primitives, '' for null/undefined
      if (val === null || val === undefined) return '';
      if (typeof val === 'object') return JSON.stringify(val);
      return String(val);
    }, path);
  }
}
