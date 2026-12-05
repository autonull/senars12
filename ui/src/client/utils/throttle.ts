/**
 * Throttle utility - creates a throttled version of a function.
 * Avoids creating new function objects in hot paths by using a closure.
 */

export function throttle(fn: () => void, ms: number): () => void {
  let last = 0;
  return () => {
    const now = Date.now();
    if (now - last >= ms) {
      last = now;
      fn();
    }
  };
}

/**
 * Creates a throttled function that can be cancelled.
 */
export function createThrottled(
  fn: () => void,
  ms: number
): { run: () => void; cancel: () => void } {
  let last = 0;
  let timeoutId: ReturnType<typeof setTimeout> | null = null;

  const run = () => {
    const now = Date.now();
    if (now - last >= ms) {
      last = now;
      fn();
    } else if (!timeoutId) {
      timeoutId = setTimeout(
        () => {
          timeoutId = null;
          last = Date.now();
          fn();
        },
        ms - (now - last)
      );
    }
  };

  const cancel = () => {
    if (timeoutId) {
      clearTimeout(timeoutId);
      timeoutId = null;
    }
  };

  return { run, cancel };
}
