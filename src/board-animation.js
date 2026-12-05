// Resolve on cancellation. Reject frame errors so the controller can
// discard the uncommitted move and make the board usable again.
export function animateFrames(duration, active, paint) {
  return new Promise((resolve, reject) => {
    const start = performance.now();
    const tick = time => {
      if (!active()) { resolve(); return; }
      const progress = Math.max(0, Math.min(1, (time - start) / duration));
      try {
        paint(progress * progress * (3 - 2 * progress));
      } catch (error) {
        reject(error);
        return;
      }
      if (progress < 1) requestAnimationFrame(tick);
      else resolve();
    };
    requestAnimationFrame(tick);
  });
}
