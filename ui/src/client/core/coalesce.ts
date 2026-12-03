/**
 * Collapse a burst of store notifications into one run per animation frame.
 *
 * Subscribers fire once per message, and a projection and a graph sync are both
 * linear in the session — replaying N messages against them costs N², so the
 * client falls behind the stream it is reading and the graph crawls while the
 * backlog drains. The work is state-based, so the last call wins: ten
 * notifications in one frame are the same pass, run once. The frame is also the
 * right deadline — what it writes lands in the paint it belongs to.
 */
export interface Coalesced {
  /** Run the action once, at the next frame; further calls until then fold into it. */
  schedule(): void;
  /** Drop a pending run — a disconnected viewport must not sync. */
  cancel(): void;
}

export const coalesce = (run: () => void): Coalesced => {
  let frame: number | undefined;
  const fire = () => {
    frame = undefined;
    run();
  };
  return {
    schedule() {
      if (frame !== undefined) return;
      frame =
        typeof requestAnimationFrame === 'function'
          ? requestAnimationFrame(fire)
          : (setTimeout(fire, 16) as unknown as number);
    },
    cancel() {
      if (frame === undefined) return;
      if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(frame);
      else clearTimeout(frame);
      frame = undefined;
    },
  };
};
