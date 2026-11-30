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

  async function findMalEntry(rawQuery) {
    const query = cleanSearchQuery(rawQuery);
    if (!query) return null;

    const key = (wantsManga(rawQuery) ? 'm:' : 'a:') + query.toLowerCase();
    const cached = cache.get(key);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.result;

    const kinds = wantsManga(rawQuery) ? ['manga', 'anime'] : ['anime', 'manga'];
    let weak = null;
    let result = null;
    outer:
    for (const kind of kinds) {
      for (const search of [searchMal, searchJikan]) {
        const found = await search(kind, query);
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
})();
