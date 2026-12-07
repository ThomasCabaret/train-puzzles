export function usageCounters(site, level, { alreadySolved = false, request = globalThis.fetch } = {}) {
  if (!site || globalThis.navigator?.doNotTrack === '1' || globalThis.navigator?.globalPrivacyControl === true) return null;

  const endpoint = `https://${site}.goatcounter.com/count`;
  let started = false, solved = alreadySolved;

  function count(path, event = false) {
    const url = new URL(endpoint);
    url.searchParams.set('p', path);
    if (event) {
      url.searchParams.set('e', 'true');
      url.searchParams.set('ns', 'true');
    }
    // The collector is optional. Its availability must never affect play.
    void request(url, { mode: 'no-cors', credentials: 'omit', referrerPolicy: 'no-referrer',
      cache: 'no-store', keepalive: true }).catch(() => {});
  }

  return {
    open() { count(level === 'tutorial' ? '/tutorial' : `/puzzles/${level}`); },
    play(won) {
      if (level === 'tutorial') return;
      if (!started) {
        started = true;
        count(`puzzles/${level}/started`, true);
      }
      if (won && !solved) {
        solved = true;
        count(`puzzles/${level}/solved`, true);
      }
    },
    reset() { started = false; solved = false; }
  };
}
