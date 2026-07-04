(function () {
  const {
    decideAction,
    cleanAnimeTitle,
    isGoodMatch,
    KNOWN_ANIME_DOMAINS,
  } = window.MalBooster;

  const SEARCH_CONTAINER_SELECTOR = '#search, #rso';
  const RESULT_ANCHOR_SELECTOR = '#search a[href], #rso a[href]';
  const RESULT_CONTAINER_SELECTOR = '.g, [data-sokoban-container], [data-ved]';
  const MAX_WAIT_MS = 3000;
  const POLL_INTERVAL_MS = 200;

  function waitForSearchContainer() {
    return new Promise((resolve) => {
      const existing = document.querySelector(SEARCH_CONTAINER_SELECTOR);
      if (existing) {
        resolve(existing);
        return;
      }

      const start = Date.now();
      const interval = setInterval(() => {
        const container = document.querySelector(SEARCH_CONTAINER_SELECTOR);
        if (container || Date.now() - start > MAX_WAIT_MS) {
          clearInterval(interval);
          resolve(container);
        }
      }, POLL_INTERVAL_MS);
    });
  }

  function getSearchQuery() {
    const input = document.querySelector('input[name="q"]');
    if (input && input.value) return input.value;

    const params = new URLSearchParams(window.location.search);
    return params.get('q') || '';
  }

  function isInternalGoogleLink(url) {
    return (
      url.startsWith('/') ||
      url.startsWith('#') ||
      url.startsWith('https://www.google.') ||
      url.startsWith('https://support.google.') ||
      url.startsWith('https://accounts.google.') ||
      url.includes('/search?')
    );
  }

  function extractDomain(url) {
    try {
      return new URL(url).hostname.replace(/^www\./, '');
    } catch {
      return '';
    }
  }

  function getOrganicResults() {
    const anchors = Array.from(document.querySelectorAll(RESULT_ANCHOR_SELECTOR));
    const results = [];
    const seenUrls = new Set();

    for (const anchor of anchors) {
      const href = anchor.href;
      if (!href || isInternalGoogleLink(href)) continue;
      if (seenUrls.has(href)) continue;
      seenUrls.add(href);

      const resultElement = anchor.closest(RESULT_CONTAINER_SELECTOR) || anchor.closest('div');
      results.push({
        element: resultElement,
        url: href,
        domain: extractDomain(href),
      });
    }

    return results;
  }

  function deriveFallbackQueries(results) {
    const queries = [];
    const seen = new Set();

    for (const result of results) {
      if (!KNOWN_ANIME_DOMAINS.includes(result.domain)) continue;
      if (!result.element) continue;

      const titleEl = result.element.querySelector('h3');
      if (!titleEl) continue;

      const cleaned = cleanAnimeTitle(titleEl.textContent.trim());
      if (!cleaned || cleaned === getSearchQuery()) continue;
      if (seen.has(cleaned)) continue;
      seen.add(cleaned);
      queries.push(cleaned);
    }

    return queries;
  }

  function findResultElement(results, url) {
    const found = results.find((r) => r.url === url);
    return found ? found.element : null;
  }

  function boostResult(url, results) {
    const resultElement = findResultElement(results, url);
    if (!resultElement) return false;

    const container = document.querySelector(SEARCH_CONTAINER_SELECTOR);
    if (!container) return false;

    const firstResult = container.querySelector(RESULT_CONTAINER_SELECTOR);
    if (firstResult === resultElement) return true; // already first

    container.insertBefore(resultElement, firstResult);
    return true;
  }

  function createInjectedResult(url, sourceResult) {
    let title = url;
    let snippet = 'MyAnimeList result';
    let displayUrl = url;

    try {
      const parsed = new URL(url);
      const pathTitle = decodeURIComponent(parsed.pathname.split('/').pop() || url).replace(/_/g, ' ');
      title = pathTitle;
      displayUrl = parsed.hostname + parsed.pathname;
    } catch {
      // keep defaults
    }

    if (sourceResult) {
      const titleEl = sourceResult.querySelector('h3');
      const snippetEl = sourceResult.querySelector('[data-sncf], .VwiC3b, .s3v94d, .s3v94d-TvC9e');
      if (titleEl) title = cleanAnimeTitle(titleEl.textContent);
      if (snippetEl) snippet = snippetEl.textContent;
    }

    // Use a clone when possible, but strip injected clones down to a consistent shape
    // so they always look like a standard text result.
    const wrapper = document.createElement('div');
    wrapper.className = sourceResult ? sourceResult.className : 'g';
    wrapper.style.marginBottom = '12px';

    const anchorWrapper = document.createElement('div');
    anchorWrapper.className = 'yuRUbf';

    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.target = '_blank';
    anchor.rel = 'noopener';
    anchor.style.textDecoration = 'none';

    const siteLine = document.createElement('div');
    siteLine.className = 'TbwUpd NJjxre';
    siteLine.style.display = 'flex';
    siteLine.style.alignItems = 'center';
    siteLine.style.gap = '8px';
    siteLine.style.marginBottom = '2px';

    const favicon = document.createElement('img');
    favicon.src = 'https://myanimelist.net/favicon.ico';
    favicon.width = 16;
    favicon.height = 16;
    favicon.style.display = 'inline-block';
    favicon.style.flexShrink = '0';
    siteLine.appendChild(favicon);

    const siteName = document.createElement('span');
    siteName.className = 'VuuXrf';
    siteName.textContent = 'MyAnimeList';
    siteName.style.color = '#202124';
    siteLine.appendChild(siteName);

    anchor.appendChild(siteLine);

    const titleEl = document.createElement('h3');
    titleEl.className = 'LC20lb MBeuO DKV0Md';
    titleEl.textContent = title;
    titleEl.style.fontSize = '20px';
    titleEl.style.fontWeight = '400';
    titleEl.style.margin = '0 0 2px 0';
    titleEl.style.color = '#8ab4f8';
    anchor.appendChild(titleEl);

    const urlLine = document.createElement('div');
    urlLine.className = 'TbwUpd NJjxre';

    const urlCite = document.createElement('cite');
    urlCite.className = 'iUh30 qLRx3b tjvcx';
    urlCite.textContent = displayUrl;
    urlCite.style.color = '#dadce0';
    urlCite.style.fontSize = '14px';
    urlCite.style.fontStyle = 'normal';
    urlLine.appendChild(urlCite);

    anchor.appendChild(urlLine);
    anchorWrapper.appendChild(anchor);
    wrapper.appendChild(anchorWrapper);

    const snippetEl = document.createElement('div');
    snippetEl.className = 'VwiC3b yXK7lf MUxGbd yDYNvb lyLwlc lEBKkf';
    snippetEl.textContent = snippet;
    snippetEl.style.color = '#bdc1c6';
    snippetEl.style.fontSize = '14px';
    snippetEl.style.lineHeight = '1.58';
    wrapper.appendChild(snippetEl);

    return wrapper;
  }

  function injectResult(url, results) {
    const container = document.querySelector(SEARCH_CONTAINER_SELECTOR);
    if (!container) return false;

    const firstResult = container.querySelector(RESULT_CONTAINER_SELECTOR);
    const injected = createInjectedResult(url, firstResult);

    if (firstResult) {
      container.insertBefore(injected, firstResult);
    } else {
      container.prepend(injected);
    }

    return true;
  }

  async function fetchInjectionUrl(queries) {
    let firstCandidate = null;

    for (let i = 0; i < queries.length; i++) {
      const query = queries[i];
      console.log('[MAL Booster] Asking background to find MAL URL for:', query);
      try {
        const response = await browser.runtime.sendMessage({
          action: 'findMalUrl',
          query: query,
        });
        console.log('[MAL Booster] Background response for', query, ':', response);
        if (response && response.url) {
          if (isGoodMatch(query, response.title || '')) {
            console.log('[MAL Booster] Good match:', response.url);
            return response.url;
          }
          console.log('[MAL Booster] Weak match, remembering as fallback:', response.url);
          if (!firstCandidate) firstCandidate = response.url;
        }
      } catch (error) {
        console.error('[MAL Booster] Injection fetch failed for', query, ':', error);
      }

      // Small delay to respect Jikan rate limits (3 requests/sec).
      if (i < queries.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 350));
      }
    }
    // Return the first weak match if no good match was found.
    return firstCandidate;
  }

  async function run() {
    console.log('[MAL Booster] Content script started');
    const container = await waitForSearchContainer();
    console.log('[MAL Booster] Search container found:', !!container);
    if (!container) return;

    const query = getSearchQuery();
    console.log('[MAL Booster] Query:', query);
    if (!query) return;

    const results = getOrganicResults();
    const urls = results.map((r) => r.url);
    const domains = results.map((r) => r.domain);
    console.log('[MAL Booster] Organic results:', results.length, urls, domains);

    const action = decideAction({ urls, domains, query });
    console.log('[MAL Booster] Action:', action);

    if (action.type === 'boost') {
      const boosted = boostResult(action.url, results);
      console.log('[MAL Booster] Boost result:', boosted);
    } else if (action.type === 'inject') {
      const fallbackQueries = deriveFallbackQueries(results);
      const queries = [action.query, ...fallbackQueries];
      console.log('[MAL Booster] Fetching MAL URL for queries:', queries);
      const injectedUrl = await fetchInjectionUrl(queries);
      console.log('[MAL Booster] Injected URL:', injectedUrl);
      if (injectedUrl) {
        const injected = injectResult(injectedUrl, results);
        console.log('[MAL Booster] Inject result:', injected);
      } else if (action.fallbackUrl) {
        const boosted = boostResult(action.fallbackUrl, results);
        console.log('[MAL Booster] Fallback boost result:', boosted);
      }
    } else {
      console.log('[MAL Booster] No action taken');
    }
  }

  run().catch((error) => {
    console.error('[MAL Booster] Unexpected error:', error);
  });
})();
