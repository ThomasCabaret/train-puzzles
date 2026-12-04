// Each probe path comes back into use after 1,024 seconds, beyond the
// 600-second Pages cache lifetime. A cache entry can span one four-second slot.
export const probeSlots = 256;
export const probeInterval = 4000;

// Inlined into the HTML so even an old, cached page can check its revision.
export function initializePageVersion({ revision, builtAt, page, released, slots, interval, languageKey }) {
  const original = new URL(location.href);
  const localePath = page.includes('/') ? page.split('/')[0] + '/' : '';
  const root = new URL('../'.repeat((released ? 2 : 0) + (localePath ? 1 : 0)) || './', original);
  const pagePath = page.endsWith('index.html') && original.pathname.endsWith('/') ? localePath || './' : page;
  const withLocation = path => {
    const url = new URL(path, root);
    url.search = original.search;
    url.hash = original.hash;
    return url;
  };
  if (released) {
    // Keep relative links rooted at the site, and bookmarks at the stable URL.
    document.querySelector('base').href = new URL(localePath, root).href;
    history.replaceState(history.state, '', withLocation(pagePath));
  }

  // A language in the path is explicit. Otherwise use the saved choice,
  // followed by the browser's ordered list of preferred languages.
  if (!localePath && languageKey) {
    let preference;
    try { preference = localStorage.getItem(languageKey); } catch { /* Storage can be disabled. */ }
    if (!['fr', 'en'].includes(preference)) {
      preference = (navigator.languages?.length ? navigator.languages : [navigator.language])
        .map(tag => tag?.toLowerCase().split('-')[0]).find(language => language === 'fr' || language === 'en');
    }
    if (preference === 'en') {
      location.replace(withLocation(`en/${pagePath === './' ? '' : pagePath}`));
      return;
    }
  }

  let pending = false;
  async function check() {
    if (pending) return;
    pending = true;
    const controller = new AbortController();
    const cancel = () => controller.abort();
    const interaction = { capture: true, signal: controller.signal };
    document.addEventListener('pointerdown', cancel, interaction);
    document.addEventListener('keydown', cancel, interaction);
    const timeout = setTimeout(cancel, 2500);
    try {
      const slot = Math.floor(Date.now() / interval) % slots;
      const response = await fetch(new URL(`./version/${slot}.json`, root), { cache: 'no-store', signal: controller.signal });
      if (!response.ok) return;
      const latest = await response.json();
      if (controller.signal.aborted || !/^[0-9a-f]{12}$/.test(latest.revision) ||
          latest.revision === revision || !Number.isSafeInteger(latest.builtAt) || latest.builtAt <= builtAt) return;
      const next = new URL(`./releases/${latest.revision}/${pagePath}`, root);
      next.search = location.search;
      next.hash = location.hash;
      location.replace(next);
    } catch {
      // The current page stays playable when its network check fails.
    } finally {
      clearTimeout(timeout);
      cancel();
      pending = false;
    }
  }

  if (!released) check();
  window.addEventListener('pageshow', event => { if (event.persisted) check(); });
}
