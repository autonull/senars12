/**
 * Leading+trailing throttle: a burst executes immediately and again with the
 * final state at the window's end, so the last value of a burst is never
 * dropped (a leading-only throttle stranded the toolbar zoom% on the
 * pre-settle fit value after every layout).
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
