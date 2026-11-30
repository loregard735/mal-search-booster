// Background script (Firefox MV2 event page) / service worker (Chrome MV3).
// Resolves a search query to a MyAnimeList entry, using MyAnimeList's own
// search (autocomplete) endpoint first and the Jikan API as a fallback.
// Requests run here instead of the content script so they are not subject
// to Google's page CSP and are made with the extension's host permission.

// Firefox loads mal-booster.js via the manifest `scripts` array. The Chrome
// service worker must import it (path is relative to this file).
if (typeof importScripts === 'function' && typeof self.MalBooster === 'undefined') {
  importScripts('mal-booster.js');
}

(function () {
  const api = typeof browser !== 'undefined' ? browser : chrome;
  const {
    cleanSearchQuery, pickBestJikanEntry, pickBestMalPrefixEntry, wantsManga,
    isUsefulLinkText, queryFromUrl, malSearchUrl,
  } = self.MalBooster;

  const MAL_PREFIX = 'https://myanimelist.net/search/prefix.json';
  const JIKAN_BASE = 'https://api.jikan.moe/v4';
  const RESULTS_PER_SEARCH = 5;
  const REQUEST_GAP_MS = 400; // be polite; Jikan allows ~3 req/s
  const RETRY_AFTER_MS = 1200;
  const REQUEST_TIMEOUT_MS = 5000; // an unreachable API must not stall the page
  const CACHE_TTL_MS = 30 * 60 * 1000;
  const CACHE_MAX = 200;

  const cache = new Map(); // query -> { at, result }
  let lastRequestAt = 0;

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  // Serializes requests so concurrent tabs don't burst past the rate limit.
  let queue = Promise.resolve();
  function throttled(fn) {
    const run = queue.then(async () => {
      const wait = lastRequestAt + REQUEST_GAP_MS - Date.now();
      if (wait > 0) await sleep(wait);
      try {
        return await fn();
      } finally {
        lastRequestAt = Date.now();
      }
    });
    queue = run.catch(() => {});
    return run;
  }

  async function fetchJson(url, attempt = 0) {
    try {
      const response = await throttled(() => fetch(url, {
        credentials: 'omit',
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      }));
      if (response.status === 429 && attempt === 0) {
        await sleep(RETRY_AFTER_MS);
        return fetchJson(url, 1);
      }
      if (!response.ok) return null;
      return await response.json();
    } catch (error) {
      console.warn('[MAL Booster] Request failed:', url, error);
      return null;
    }
  }

  async function searchMal(kind, query) {
    if (query.length < 3) return null; // MAL's prefix search needs 3+ chars
    const url = `${MAL_PREFIX}?type=${kind}&keyword=${encodeURIComponent(query)}&v=1`;
    return pickBestMalPrefixEntry(query, await fetchJson(url));
  }

  async function searchJikan(kind, query) {
    const url = `${JIKAN_BASE}/${kind}?q=${encodeURIComponent(query)}&limit=${RESULTS_PER_SEARCH}`;
    return pickBestJikanEntry(query, await fetchJson(url));
  }

  // onlyKind ('anime' | 'manga') restricts the search to one type; otherwise
  // anime is tried first unless the query mentions manga. lenient also
  // accepts an entry sharing a distinctive word with the query (for explicit
  // user searches: "Frieren: Beyond Journey's End" -> "Sousou no Frieren").
  async function findMalEntry(rawQuery, onlyKind = null, lenient = false) {
    const query = cleanSearchQuery(rawQuery);
    if (!query) return null;

    const kinds = onlyKind ? [onlyKind]
      : wantsManga(rawQuery) ? ['manga', 'anime'] : ['anime', 'manga'];
    const key = kinds.join('>') + (lenient ? '~' : '') + ':' + query.toLowerCase();
    const cached = cache.get(key);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.result;

    let weak = null;
    let result = null;
    outer:
    for (const kind of kinds) {
      for (const search of [searchMal, searchJikan]) {
        const found = await search(kind, query);
        if (found && !found.matched && lenient && found.related) {
          found.matched = true;
        }
        if (found && found.matched) {
          result = found;
          break outer;
        }
        if (found && !weak) weak = found;
      }
    }
    result = result || weak;

    // Don't cache total failures (e.g. network down) so a reload can retry.
    if (!result) return null;
    if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value);
    cache.set(key, { at: Date.now(), result });
    return result;
  }

  api.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (!message || message.action !== 'findMalUrl') return false;
    findMalEntry(String(message.query || ''))
      .then((result) => sendResponse(result || { url: null }))
      .catch(() => sendResponse({ url: null }));
    return true; // keep the channel open for the async response
  });

  // ---------------------------------------------------------------------
  // Context menu: "Search on MyAnimeList" › Anime / Manga, for selected text
  // and for links. Opens the best-matching MAL entry, or MAL's search page
  // when there is no confident match.

  const menus = api.menus || api.contextMenus;
  const MENU_ROOT = 'mal-search';
  const MENU_KINDS = { 'mal-search-anime': 'anime', 'mal-search-manga': 'manga' };
  const MENU_LOOKUP_MS = 3000; // don't keep the user waiting longer than this
  const MAX_QUERY_CHARS = 100;

  const t = (key, fallback) => (api.i18n && api.i18n.getMessage(key)) || fallback;

  async function createMenus() {
    if (!menus) return;
    try {
      await menus.removeAll(); // promise-based in Firefox and Chrome MV3
    } catch {
      // nothing to remove
    }
    const contexts = ['selection', 'link'];
    menus.create({ id: MENU_ROOT, title: t('menuRoot', 'Search on MyAnimeList'), contexts });
    menus.create({ id: 'mal-search-anime', parentId: MENU_ROOT, title: t('menuAnime', 'Anime'), contexts });
    menus.create({ id: 'mal-search-manga', parentId: MENU_ROOT, title: t('menuManga', 'Manga'), contexts });
  }

  api.runtime.onInstalled.addListener(createMenus);
  if (api.runtime.onStartup) api.runtime.onStartup.addListener(createMenus);

  // Chrome doesn't report a link's text (Firefox does, as info.linkText).
  // Clicking a menu item grants activeTab, so read it from the page.
  async function readLinkText(info, tab) {
    if (info.linkText) return info.linkText;
    if (!api.scripting || !tab || tab.id === undefined) return '';
    try {
      const [injection] = await api.scripting.executeScript({
        target: { tabId: tab.id, frameIds: [info.frameId || 0] },
        args: [info.linkUrl],
        func: (url) => {
          for (const a of document.querySelectorAll('a[href]')) {
            if (a.href !== url) continue;
            const img = a.querySelector('img[alt]');
            const text = (a.innerText || a.getAttribute('aria-label') || a.title
              || (img && img.alt) || '').trim();
            if (text) return text;
          }
          return '';
        },
      });
      return (injection && injection.result) || '';
    } catch (error) {
      console.warn('[MAL Booster] Could not read link text:', error);
      return '';
    }
  }

  async function queryFromClick(info, tab) {
    let text = (info.selectionText || '').trim();
    if (!text && info.linkUrl) {
      text = (await readLinkText(info, tab)).trim();
      // Link texts like "here" say nothing; the URL slug often does.
      if (!isUsefulLinkText(text)) text = queryFromUrl(info.linkUrl) || text;
    }
    return text.replace(/\s+/g, ' ').slice(0, MAX_QUERY_CHARS).trim();
  }

  function withTimeout(promise, ms) {
    return Promise.race([promise, sleep(ms).then(() => null)]);
  }

  function openNextTo(tab, url) {
    const props = { url };
    if (tab && tab.id !== undefined && tab.id >= 0) {
      props.index = tab.index + 1;
      props.openerTabId = tab.id;
    }
    return api.tabs.create(props);
  }

  async function onMenuClicked(info, tab) {
    const kind = MENU_KINDS[info.menuItemId];
    if (!kind) return;
    const query = await queryFromClick(info, tab);
    if (!query) return;

    const entry = await withTimeout(findMalEntry(query, kind, true).catch(() => null), MENU_LOOKUP_MS);
    openNextTo(tab, entry && entry.matched ? entry.url : malSearchUrl(kind, query));
  }

  if (menus) menus.onClicked.addListener(onMenuClicked);
})();
