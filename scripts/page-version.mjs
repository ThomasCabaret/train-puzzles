// Each probe path comes back into use after 1,024 seconds, beyond the
// 600-second Pages cache lifetime. A cache entry can span one four-second slot.
export const probeSlots = 256;
export const probeInterval = 4000;
export const releaseFallbackKey = '_release';

// Inlined into the HTML so even an old, cached page can check its revision.
export function initializePageVersion({ revision, builtAt, page, released, slots, interval, languageKey, fallbackKey }) {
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
  const failedRevision = original.searchParams.get(fallbackKey);
  if (failedRevision) {
    original.searchParams.delete(fallbackKey);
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

  // Follow in-game links within the displayed release. Direct visits, bookmarks
  // and refreshes keep using the stable addresses and can still discover updates.
  window.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const link = event.target?.closest?.('a[href]');
    const href = link?.getAttribute('href');
    if (!/^\.\/[a-z][a-z0-9-]*\.html(?:[?#].*)?$/.test(href) ||
        (link.target && link.target !== '_self') || link.hasAttribute('download')) return;
    event.preventDefault();
    location.assign(new URL(`releases/${revision}/${localePath}${href.slice(2)}`, root));
  });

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
      if (controller.signal.aborted || !/^[0-9a-f]{12}$/.test(latest.revision) || latest.revision === failedRevision ||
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

export function recoverMissingRelease(pages, fallbackKey) {
  const url = new URL(location.href);
  const match = url.pathname.match(/^(.*\/)releases\/([0-9a-f]{12})\/((?:fr\/|en\/)?)([^/]*)$/);
  if (!match) return;
  const [, root, revision, localePath, file] = match;
  if (!pages.includes(file || 'index.html')) return;
  url.pathname = root + localePath + file;
  // If the version marker is briefly ahead of the published files, do not
  // bounce straight back to the same missing release.
  url.searchParams.set(fallbackKey, revision);
  location.replace(url);
}
