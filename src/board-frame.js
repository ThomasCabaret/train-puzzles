const margin = 16;
const maxUnitPixels = 90;

export function boardFrame(bounds, width, height, maxScale, zoom = 0) {
  const scale = zoom ? Math.min(zoom, maxScale) : Math.min(maxScale,
    (width - 2 * margin) / bounds.width, (height - 2 * margin) / bounds.height);
  const w = width / scale, h = height / scale;
  return [bounds.x + (bounds.width - w) / 2, bounds.y + (bounds.height - h) / 2, w, h];
}

export function setupBoardFrame(board, unit) {
  const wrap = board.closest('.board-wrap');
  const maxScale = maxUnitPixels / unit;
  let bounds, zoom = 0;

  function layout() {
    if (!bounds) return;
    const width = board.clientWidth, height = board.clientHeight;
    if (width <= 2 * margin || height <= 2 * margin) return;
    const frame = boardFrame(bounds, width, height, maxScale, zoom);
    wrap.toggleAttribute('data-zoom-limit', !zoom && width / frame[2] >= maxScale - .005);
    board.setAttribute('viewBox', frame.join(' '));
    const background = board.querySelector('#board-background');
    for (const [index, attr] of ['x', 'y', 'width', 'height'].entries()) background.setAttribute(attr, frame[index]);
  }

  function refresh() {
    const extents = [...board.querySelectorAll('[data-board-extent]')].map(element => element.getBBox());
    if (!extents.length) return;
    // getBBox measures the paths and glyphs. Leave room for their strokes,
    // vehicle outlines at the buffers and the reservation rings at turnouts.
    const outset = 8;
    const x = Math.min(...extents.map(box => box.x)) - outset;
    const y = Math.min(...extents.map(box => box.y)) - outset;
    const right = Math.max(...extents.map(box => box.x + box.width)) + outset;
    const bottom = Math.max(...extents.map(box => box.y + box.height)) + outset;
    bounds = { x, y, width: right - x, height: bottom - y };
    setZoom(zoom);
  }

  function setZoom(scale) {
    zoom = Math.min(scale, maxScale);
    const width = zoom ? bounds.width * zoom + 2 * margin : 0;
    const height = zoom ? bounds.height * zoom + 2 * margin : 0;
    wrap.style.setProperty('--board-width', `${width}px`);
    wrap.style.setProperty('--board-height', `${height}px`);
    layout();
  }

  new ResizeObserver(layout).observe(wrap);
  document.fonts.ready.then(refresh);
  return { refresh, maxScale, setZoom };
}
