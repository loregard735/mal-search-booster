(function () {
  const MalBooster = typeof self !== 'undefined' ? self.MalBooster : null;

  async function fetchJson(url) {
    try {
      const response = await fetch(url, {
        credentials: 'omit',
        redirect: 'follow',
      });
      if (!response.ok) return null;
      return await response.json();
    } catch (error) {
      console.error('[MAL Booster] Fetch failed:', url, error);
      return null;
    }
  }

  async function findMalUrl(query) {
    const encodedQuery = encodeURIComponent(query);

    const animeUrl = `https://api.jikan.moe/v4/anime?q=${encodedQuery}&limit=1`;
    const animeResponse = await fetchJson(animeUrl);
    const animeUrlResult = MalBooster
      ? MalBooster.parseMalLinkFromJikanResponse(animeResponse)
      : null;
    if (animeUrlResult) return animeUrlResult;

    const mangaUrl = `https://api.jikan.moe/v4/manga?q=${encodedQuery}&limit=1`;
    const mangaResponse = await fetchJson(mangaUrl);
    return MalBooster
      ? MalBooster.parseMalLinkFromJikanResponse(mangaResponse)
      : null;
  }

  browser.runtime.onMessage.addListener((message, sender, sendResponse) => {
    if (message.action === 'findMalUrl') {
      findMalUrl(message.query).then((result) => {
        sendResponse(result || { url: null, title: null });
      });
      return true; // keep channel open for async response
    }
    return false;
  });
})();
