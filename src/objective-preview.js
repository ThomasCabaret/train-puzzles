export function objectivePreview(button, stage, prepare) {
  const coarsePointer = matchMedia('(hover: none)');
  const wrap = stage.querySelector('.board-wrap');
  let input = null, timeout, scrollLeft;
  button.setAttribute('aria-pressed', 'false');

  function hide() {
    if (!input) return false;
    clearTimeout(timeout);
    input = null;
    stage.classList.remove('showing-objective');
    wrap.scrollLeft = scrollLeft;
    button.setAttribute('aria-pressed', 'false');
    return true;
  }

  function show(source) {
    if (button.disabled || !prepare()) return;
    clearTimeout(timeout);
    if (!input) scrollLeft = wrap.scrollLeft;
    input = source;
    stage.classList.add('showing-objective');
    button.setAttribute('aria-pressed', 'true');
    if (source === 'tap') timeout = setTimeout(hide, 2000);
  }

  button.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') show('hover'); });
  button.addEventListener('pointerleave', () => { if (input === 'hover') hide(); });
  button.addEventListener('click', event => {
    const touch = event.pointerType ? ['touch', 'pen'].includes(event.pointerType) : coarsePointer.matches;
    if (event.detail !== 0 && !touch) return;
    if (input) hide();
    else show('tap');
  });
  button.addEventListener('blur', hide);
  stage.addEventListener('pointerenter', hide);
  document.addEventListener('pointerdown', event => { if (!button.contains(event.target)) hide(); }, true);
  document.addEventListener('visibilitychange', () => { if (document.hidden) hide(); });
  window.addEventListener('blur', hide);
  return { hide };
}
