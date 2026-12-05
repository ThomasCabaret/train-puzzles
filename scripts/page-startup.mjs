// Run in the head so portrait pages never paint the desktop layout first.
export function startGamePage() {
  const html = document.documentElement;
  html.setAttribute('data-game-starting', '');
  window.addEventListener('load', () => {
    // The game removes the flag after building the board and its controls.
    // If initialization threw or a module failed to load, show a way forward.
    if (!html.hasAttribute('data-game-starting')) return;
    document.getElementById('startup-error').hidden = false;
    html.setAttribute('data-game-failed', '');
    html.removeAttribute('data-game-starting');
  }, { once: true });
}
