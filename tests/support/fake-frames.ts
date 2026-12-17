/** Stands in for requestAnimationFrame: a frame runs only when the test asks. */
export function fakeFrames() {
  const queue = new Map<number, () => void>();
  let next = 1;
  const tick = (): void => {
    const callbacks = [...queue.values()];
    queue.clear();
    for (const callback of callbacks) callback();
  };
  return {
    requestFrame: (callback: () => void): number => {
      queue.set(next, callback);
      return next++;
    },
    cancelFrame: (handle: number): void => {
      queue.delete(handle);
    },
    pending: () => queue.size,
    tick,
    /** Runs until nothing asks for another frame; returns the number of frames. */
    settle: (): number => {
      let frames = 0;
      while (queue.size > 0) {
        if (++frames > 1000) throw new Error("layout does not settle");
        tick();
      }
      return frames;
    },
  };
}
