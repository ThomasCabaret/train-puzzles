const distanceSquared = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const pointOf = event => ({ x: event.clientX, y: event.clientY });

export function nearestDrop(point, origin, targets, radius) {
  let best = Math.min(distanceSquared(point, origin), radius ** 2), destination = null;
  for (const [index, target] of targets.entries()) {
    const distance = distanceSquared(point, target);
    if (distance + 1e-8 < best) { best = distance; destination = index; }
  }
  return destination;
}

export function boardGestures(board, unit, { canDrag, prepare, preview, drop }) {
  const wrap = board.closest('.board-wrap');
  let gesture, frame = 0, skipClick = false;
  const onBoard = point => {
    const bounds = wrap.getBoundingClientRect();
    return point.x >= bounds.left && point.x < bounds.right && point.y >= bounds.top && point.y < bounds.bottom;
  };
  const toBoard = (point, matrix) => new DOMPoint(point.x, point.y).matrixTransform(matrix.inverse());

  function destination(current) {
    const { point, offset, origin, targets } = current;
    if (!offset || !onBoard(point)) return null;
    const matrix = board.getScreenCTM();
    if (!matrix) return null;
    const position = toBoard(point, matrix);
    const radius = Math.max(unit * .62, (current.touch ? 23 : 15) / Math.abs(matrix.a));
    return nearestDrop({ x: position.x - offset.x, y: position.y - offset.y }, origin, targets, radius);
  }

  function showDestination() {
    const next = destination(gesture);
    if (gesture.destination === next) return;
    gesture.destination = next;
    preview(next);
  }

  function panAtEdge() {
    frame = 0;
    if (!gesture?.active || !gesture.targets?.length || !onBoard(gesture.point) || wrap.scrollWidth <= wrap.clientWidth) return;
    const { left, right } = wrap.getBoundingClientRect();
    const x = gesture.point.x;
    const margin = 35;
    const speed = 13 * (Math.max(0, 1 - (right - x) / margin) - Math.max(0, 1 - (x - left) / margin));
    if (!speed) return;
    const before = wrap.scrollLeft;
    wrap.scrollLeft += speed;
    if (wrap.scrollLeft === before) return;
    showDestination();
    frame = requestAnimationFrame(panAtEdge);
  }

  function cancel() {
    if (!gesture) return false;
    const { id, active, vehicle } = gesture;
    gesture = null;
    cancelAnimationFrame(frame);
    frame = 0;
    board.classList.remove('dragging-stock', 'panning-board');
    if (board.hasPointerCapture(id)) board.releasePointerCapture(id);
    if (active && vehicle) preview(null);
    skipClick = true;
    return true;
  }

  board.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || gesture) return;
    skipClick = false;
    if (event.target.closest('[data-coupling]')) return;
    const vehicle = event.target.closest('[data-vehicle]')?.dataset.vehicle;
    if (vehicle ? !canDrag() : event.pointerType !== 'mouse') return;
    const start = pointOf(event);
    gesture = { id: event.pointerId, vehicle, start, active: false, touch: event.pointerType !== 'mouse',
      scrollLeft: wrap.scrollLeft, scrollTop: window.scrollY, destination: null };
  });
  board.addEventListener('dragstart', event => event.preventDefault());

  window.addEventListener('pointermove', event => {
    if (gesture?.id !== event.pointerId) return;
    gesture.point = pointOf(event);
    if (!gesture.active) {
      if (distanceSquared(gesture.start, gesture.point) < (gesture.touch ? 9 : 5) ** 2) return;
      gesture.active = true;
      board.setPointerCapture(gesture.id);
      board.classList.add(gesture.vehicle ? 'dragging-stock' : 'panning-board');
      if (gesture.vehicle) {
        const { origin, targets } = prepare(gesture.vehicle);
        const matrix = board.getScreenCTM();
        if (origin && matrix) {
          const grabbed = toBoard(gesture.start, matrix);
          Object.assign(gesture, { origin, targets, offset: { x: grabbed.x - origin.x, y: grabbed.y - origin.y } });
        }
      }
    }
    event.preventDefault();
    if (gesture.vehicle) {
      showDestination();
      if (!frame) frame = requestAnimationFrame(panAtEdge);
    } else {
      wrap.scrollLeft = gesture.scrollLeft + gesture.start.x - gesture.point.x;
      window.scrollTo({ top: gesture.scrollTop + gesture.start.y - gesture.point.y, behavior: 'instant' });
    }
  });

  window.addEventListener('pointerup', event => {
    if (gesture?.id !== event.pointerId) return;
    if (!gesture.active) { gesture = null; return; }
    gesture.point = pointOf(event);
    const target = gesture.vehicle ? destination(gesture) : null;
    cancel();
    if (target !== null) drop(target);
  });
  window.addEventListener('pointercancel', event => {
    if (gesture?.id === event.pointerId) cancel();
  });
  window.addEventListener('blur', cancel);
  board.addEventListener('lostpointercapture', event => {
    if (event.target === board && gesture?.id === event.pointerId) cancel();
  });

  return {
    cancel,
    consumeClick(event) {
      if (!skipClick || event.type !== 'click' || event.detail === 0 || !board.contains(event.target)) return false;
      skipClick = false;
      return true;
    }
  };
}
