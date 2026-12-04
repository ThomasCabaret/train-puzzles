const distanceSquared = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const pointOf = event => ({ x: event.clientX, y: event.clientY });
const vehicleAt = target => target.closest('[data-vehicle]')?.dataset.vehicle;

export function formationCenter(vehicles) {
  const units = vehicles.toSorted((a, b) => a.id.localeCompare(b.id)).flatMap(vehicle => vehicle.units);
  return {
    x: units.reduce((sum, unit) => sum + unit.x, 0) / units.length,
    y: units.reduce((sum, unit) => sum + unit.y, 0) / units.length,
    units
  };
}

function changeOfShape(origin, target) {
  const dx = target.x - origin.x, dy = target.y - origin.y;
  return origin.units?.reduce((sum, unit, i) =>
    sum + distanceSquared({ x: unit.x + dx, y: unit.y + dy }, target.units[i]), 0) ?? 0;
}

export function nearestDrop(point, origin, targets, radius, cancelRadius = 0) {
  const distanceToOrigin = distanceSquared(point, origin);
  if (distanceToOrigin <= cancelRadius ** 2) return null;
  let best = radius ** 2, destination = null;
  for (const [index, target] of targets.entries()) {
    const distance = distanceSquared(point, target);
    const sameOrigin = distanceSquared(target, origin) < 1e-8;
    if (!sameOrigin && distance + 1e-8 >= distanceToOrigin) continue;
    // Equal centers can describe different formations. Prefer the one
    // closest to the original shape after translation and offer both on drop.
    const sameDistance = destination !== null && Math.abs(distance - best) < 1e-8;
    if (distance + 1e-8 < best ||
        (sameDistance && changeOfShape(origin, target) < changeOfShape(origin, targets[destination]))) {
      best = distance;
      destination = index;
    }
  }
  return destination;
}

export function nearbyDrops(targets, selected, radius) {
  return targets.flatMap((target, i) => distanceSquared(target, targets[selected]) <= radius ** 2 ? [i] : []);
}

export function boardGestures(board, unit, { canDrag, tap, prepare, preview, drop }) {
  const wrap = board.closest('.board-wrap');
  let gesture, frame = 0, skipClick = false;
  const onBoard = point => {
    const bounds = wrap.getBoundingClientRect();
    return point.x >= bounds.left && point.x < bounds.right && point.y >= bounds.top && point.y < bounds.bottom;
  };
  const toBoard = (point, matrix) => new DOMPoint(point.x, point.y).matrixTransform(matrix.inverse());

  function destination(current) {
    const { point, offset, origin, targets, touch } = current;
    if (!offset || !onBoard(point)) return { index: null };
    const matrix = board.getScreenCTM();
    if (!matrix) return { index: null };
    const scale = Math.abs(matrix.a);
    const position = toBoard(point, matrix);
    const radius = Math.max(unit * .62, (touch ? 23 : 15) / scale);
    const translated = { x: position.x - offset.x, y: position.y - offset.y };
    return { index: nearestDrop(translated, origin, targets, radius, (touch ? 9 : 5) / scale), scale };
  }

  function showDestination() {
    const { index: next } = destination(gesture);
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
      scrollLeft: wrap.scrollLeft, scrollTop: window.scrollY, destination: null };
  }

  function move(point, event) {
    gesture.point = point;
    if (!gesture.active) {
      if (distanceSquared(gesture.start, gesture.point) < (gesture.touch ? 9 : 5) ** 2) return;
      gesture.active = true;
      if (gesture.source === 'pointer') board.setPointerCapture(gesture.id);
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
    if (gesture.source === 'pointer' && event.cancelable) event.preventDefault();
    if (gesture.vehicle) {
      showDestination();
      if (!frame) frame = requestAnimationFrame(panAtEdge);
    } else {
      wrap.scrollLeft = gesture.scrollLeft + gesture.start.x - gesture.point.x;
      window.scrollTo({ top: gesture.scrollTop + gesture.start.y - gesture.point.y, behavior: 'instant' });
    }
  }

  function end(point) {
    const { active, vehicle, source, touch, targets } = gesture;
    if (!active) {
      gesture = null;
      if (source === 'touch') tap(vehicle);
      return;
    }
    gesture.point = point;
    const { index, scale } = vehicle ? destination(gesture) : { index: null };
    cancel();
    if (index !== null) drop(index, nearbyDrops(targets, index, (touch ? 11 : 6) / scale), touch);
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
