const distanceSquared = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const pointOf = event => ({ x: event.clientX, y: event.clientY });
const vehicleAt = target => target.closest('[data-vehicle]')?.dataset.vehicle;

export function boardGestures(board, { canDrag, tap, prepare, preview, drop, panInBoard = () => false }) {
  const wrap = board.closest('.board-wrap');
  let gesture, frame = 0, skipClick = false;
  const onBoard = point => {
    const bounds = wrap.getBoundingClientRect();
    return point.x >= bounds.left && point.x < bounds.right && point.y >= bounds.top && point.y < bounds.bottom;
  };
  const toBoard = (point, matrix) => new DOMPoint(point.x, point.y).matrixTransform(matrix.inverse());

  function destination(current) {
    const { point, targetAt } = current;
    if (!targetAt || !onBoard(point)) return null;
    const matrix = board.getScreenCTM();
    return matrix ? targetAt(toBoard(point, matrix)) : null;
  }

  function showDestination() {
    const next = destination(gesture);
    if (gesture.destination === next) return;
    gesture.destination = next;
    preview(next);
  }

  function panAtEdge() {
    frame = 0;
    if (!gesture?.active || !gesture.targetAt || !onBoard(gesture.point)) return;
    const { left, right, top, bottom } = wrap.getBoundingClientRect();
    const { x, y } = gesture.point;
    const margin = 35;
    const speed = (point, start, end) => 13 * (Math.max(0, 1 - (end - point) / margin) - Math.max(0, 1 - (point - start) / margin));
    const beforeX = wrap.scrollLeft, beforeY = wrap.scrollTop;
    if (wrap.scrollWidth > wrap.clientWidth) wrap.scrollLeft += speed(x, left, right);
    if (panInBoard() && wrap.scrollHeight > wrap.clientHeight) wrap.scrollTop += speed(y, top, bottom);
    if (wrap.scrollLeft === beforeX && wrap.scrollTop === beforeY) return;
    showDestination();
    frame = requestAnimationFrame(panAtEdge);
  }

  function cancel() {
    if (!gesture) return false;
    const { id, active, vehicle, source } = gesture;
    gesture = null;
    cancelAnimationFrame(frame);
    frame = 0;
    board.classList.remove('dragging-stock', 'panning-board');
    if (source === 'pointer' && board.hasPointerCapture(id)) board.releasePointerCapture(id);
    if (active && vehicle) preview(null);
    skipClick = true;
    return true;
  }

  function start(id, source, vehicle, point, touch) {
    gesture = { id, source, vehicle, start: point, active: false, touch,
      scrollLeft: wrap.scrollLeft, scrollTop: panInBoard() ? wrap.scrollTop : window.scrollY, destination: null };
  }

  function move(point, event) {
    gesture.point = point;
    if (!gesture.active) {
      if (distanceSquared(gesture.start, gesture.point) < (gesture.touch ? 9 : 5) ** 2) return;
      gesture.active = true;
      if (gesture.source === 'pointer') board.setPointerCapture(gesture.id);
      board.classList.add(gesture.vehicle ? 'dragging-stock' : 'panning-board');
      if (gesture.vehicle) {
        const matrix = board.getScreenCTM();
        if (matrix) gesture.targetAt = prepare(gesture.vehicle, toBoard(gesture.start, matrix));
      }
    }
    if (gesture.source === 'pointer' && event.cancelable) event.preventDefault();
    if (gesture.vehicle) {
      showDestination();
      if (!frame) frame = requestAnimationFrame(panAtEdge);
    } else {
      wrap.scrollLeft = gesture.scrollLeft + gesture.start.x - gesture.point.x;
      const top = gesture.scrollTop + gesture.start.y - gesture.point.y;
      if (panInBoard()) wrap.scrollTop = top;
      else window.scrollTo({ top, behavior: 'instant' });
    }
  }

  function end(point) {
    const { active, vehicle, source } = gesture;
    if (!active) {
      gesture = null;
      if (source === 'touch') tap(vehicle);
      return;
    }
    gesture.point = point;
    const index = vehicle ? destination(gesture) : null;
    cancel();
    if (index !== null) drop(index);
  }

  board.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || gesture) return;
    skipClick = false;
    if (event.target.closest('[data-coupling]')) return;
    const vehicle = vehicleAt(event.target);
    if (vehicle ? !canDrag() : event.pointerType !== 'mouse') return;
    start(event.pointerId, 'pointer', vehicle, pointOf(event), event.pointerType !== 'mouse');
  });
  board.addEventListener('dragstart', event => event.preventDefault());
  window.addEventListener('pointermove', event => {
    if (gesture?.source === 'pointer' && gesture.id === event.pointerId) move(pointOf(event), event);
  });
  window.addEventListener('pointerup', event => {
    if (gesture?.source === 'pointer' && gesture.id === event.pointerId) end(pointOf(event));
  });
  window.addEventListener('pointercancel', event => {
    if (gesture?.source === 'pointer' && gesture.id === event.pointerId) cancel();
  });
  board.addEventListener('lostpointercapture', event => {
    if (event.target === board && gesture?.source === 'pointer' && gesture.id === event.pointerId) cancel();
  });

  // Cancel the browser scroll at the start of a touch on a vehicle. An SVG
  // touch target stays mounted until touchend, even if its selection changes.
  board.addEventListener('touchstart', event => {
    if (event.touches.length !== 1) {
      if (gesture?.source === 'touch') cancel();
      return;
    }
    const vehicle = vehicleAt(event.target);
    const pendingPointer = gesture?.source === 'pointer' && gesture.touch && !gesture.active;
    if ((gesture && !pendingPointer) || !vehicle || !canDrag() || !event.cancelable) return;
    event.preventDefault();
    skipClick = false;
    const touch = event.changedTouches[0];
    start(touch.identifier, 'touch', vehicle, pointOf(touch), true);
  }, { passive: false });
  const activeTouch = event => gesture?.source === 'touch' &&
    Array.from(event.changedTouches).find(touch => touch.identifier === gesture.id);
  board.addEventListener('touchmove', event => {
    const touch = activeTouch(event);
    if (!touch) return;
    if (event.cancelable) event.preventDefault();
    move(pointOf(touch), event);
  }, { passive: false });
  board.addEventListener('touchend', event => {
    const touch = activeTouch(event);
    if (touch) {
      if (event.cancelable) event.preventDefault();
      end(pointOf(touch));
    }
  });
  board.addEventListener('touchcancel', event => {
    if (activeTouch(event)) cancel();
  });
  window.addEventListener('blur', cancel);

  return {
    cancel,
    consumeClick(event) {
      if (!skipClick || event.type !== 'click' || event.detail === 0 || !board.contains(event.target)) return false;
      skipClick = false;
      return true;
    }
  };
}
