/** Base fold view interface and shared version/staleness wrapper. */

export interface FoldView<T> {
  /** View name. */
  name: string;
  /** Current version. */
  version: number;
  /** Last updated timestamp. */
  lastUpdated: number;
  /** Whether view is stale (needs refresh). */
  stale: boolean;
  /** Refresh the view from the log. */
  refresh(): Promise<void>;
  /** Evict the view (forgetting). */
  evict(): void;
  /** Get the view data. */
  getData(): T;
}

/** Shared FoldView implementation: tracks version/staleness around rebuild/clear. */
export function createViewBase<T>(
  name: string,
  data: T,
  rebuild: () => void,
  clear: () => void
): FoldView<T> {
  let version = 0;
  let lastUpdated = 0;
  let stale = true;

  return {
    name,
    get version() {
      return version;
    },
    get lastUpdated() {
      return lastUpdated;
    },
    get stale() {
      return stale;
    },
    async refresh() {
      rebuild();
      version++;
      lastUpdated = Date.now();
      stale = false;
    },
    evict() {
      clear();
      stale = true;
    },
    getData() {
      return data;
    },
  };
}
