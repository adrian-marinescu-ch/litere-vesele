/**
 * The small update controller is embedded directly in generated HTML.
 * It must not depend on versioned files: stale HTML needs to discover a
 * deployment even after its old assets have been removed.
 */
export function createBuildUpdater({ version, getPageURL, fetchManifest, replace, nonce = () => Date.now().toString(36) }) {
  const validVersion = (value) => typeof value === 'string' && /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,127}$/.test(value);
  let pending = null;
  let checking = null;
  let navigating = false;
  let sequence = 0;

  function check() {
    if (checking) return checking;
    checking = (async () => {
      try {
        const url = new URL('./version.json', getPageURL());
        url.searchParams.set('_check', nonce() + '-' + (++sequence));
        const latest = await fetchManifest(url);
        if (!validVersion(latest?.version)) return false;
        // A successful check is authoritative; a transient failure is not.
        pending = latest.version === version ? null : latest.version;
        return pending !== null;
      } catch {
        return false;
      }
    })().finally(() => { checking = null; });
    return checking;
  }

  function applyPending() {
    if (navigating) return true;
    if (!pending) return false;
    const url = new URL(getPageURL());
    if (url.searchParams.get('lv_build') === pending) {
      // If the CDN still returned stale HTML for the new URL, retry once
      // with another URL, but never enter an infinite navigation loop.
      if (url.searchParams.has('lv_retry')) return false;
      url.searchParams.set('lv_retry', nonce() + '-' + (++sequence));
    } else {
      url.searchParams.set('lv_build', pending);
      url.searchParams.delete('lv_retry');
    }
    navigating = true;
    replace(url.href);
    return true;
  }

  return { check, applyPending, hasPending: () => pending !== null };
}

/** This function is also embedded in HTML; keep all dependencies explicit. */
export async function bootVersionedPage(version, entry, createUpdater) {
  async function fetchManifest(url) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3500);
    try {
      const response = await fetch(url, {
        cache: 'no-store',
        credentials: 'same-origin',
        signal: controller.signal,
      });
      if (!response.ok) throw new Error('Version check failed');
      return await response.json();
    } finally {
      clearTimeout(timeout);
    }
  }

  const updater = createUpdater({
    version,
    getPageURL: () => window.location.href,
    fetchManifest,
    replace: (url) => window.location.replace(url),
  });
  window.litereVeseleUpdate = updater;

  // Check before importing the application; avoid loading stale JS after a
  // deployment. A network failure must not block a previously cached build.
  await updater.check();
  if (updater.applyPending()) return;

  // A running round is never reloaded by a timer. The quiz calls
  // applyPending() before starting a new round.
  const checkVisible = () => {
    if (document.visibilityState === 'visible') void updater.check();
  };
  document.addEventListener('visibilitychange', checkVisible);
  window.addEventListener('pageshow', (event) => {
    if (event.persisted) checkVisible();
  });
  window.addEventListener('online', checkVisible);
  setInterval(checkVisible, 60_000);

  try {
    await import(new URL(entry, document.baseURI).href);
  } catch (error) {
    // A deployment may replace the asset tree between the check and import.
    await updater.check();
    if (updater.applyPending()) return;
    console.error('Unable to load quiz build', error);
    const panel = document.getElementById('quizPanel');
    if (!panel) return;
    const language = new URL(window.location.href).searchParams.get('lang') === 'en' ? 'en' : 'ro';
    const message = document.createElement('p');
    message.setAttribute('role', 'alert');
    message.textContent = language === 'en'
      ? 'Could not load this version. Please retry.'
      : 'Nu am putut încărca această versiune. Încearcă din nou.';
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.className = 'primary-button';
    retry.textContent = language === 'en' ? 'Reload' : 'Reîncarcă';
    retry.addEventListener('click', () => {
      const url = new URL(window.location.href);
      url.searchParams.delete('lv_retry');
      url.searchParams.set('lv_reload', Date.now().toString(36));
      window.location.replace(url.href);
    });
    panel.replaceChildren(message, retry);
  }
}
