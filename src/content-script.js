// Content script: runs on Google search result pages.
// Boosts an existing MyAnimeList entry to the top, or injects one resolved
// through the background script (Jikan API) when the page is anime-related.

(function () {
  'use strict';

  // Run once per page (guards against double injection).
  if (window.__malBoosterRan) return;
  window.__malBoosterRan = true;

  // Firefox exposes `browser` (promise-based); Chrome MV3's `chrome` also
  // returns promises for runtime.sendMessage.
  const api = typeof globalThis.browser !== 'undefined' ? globalThis.browser : globalThis.chrome;

  const {
    decideAction,
    cleanAnimeTitle,
    hostnameOf,
    isAnimeRelated,
    truncate,
    untranslateUrl,
    parseCiteUrl,
    KNOWN_ANIME_DOMAINS,
  } = window.MalBooster;

  // Set to true (or run `localStorage.malBoosterDebug = 1` on Google) to log.
  let DEBUG = false;
  try {
    DEBUG = DEBUG || window.localStorage.getItem('malBoosterDebug') === '1';
  } catch {
    // storage may be blocked
  }
  const log = (...args) => { if (DEBUG) console.log('[MAL Booster]', ...args); };

  const CONTAINER_SELECTORS = ['#rso', '#search'];
  const MAX_WAIT_MS = 5000;
  const MAX_FALLBACK_QUERIES = 2;
  const SNIPPET_MAX_CHARS = 220;

  function findContainer() {
    for (const selector of CONTAINER_SELECTORS) {
      const el = document.querySelector(selector);
      if (el) return el;
    }
    return null;
  }

  function waitForContainer() {
    const existing = findContainer();
    if (existing && existing.querySelector('a h3')) return Promise.resolve(existing);

    return new Promise((resolve) => {
      const observer = new MutationObserver(() => {
        const container = findContainer();
        if (container && container.querySelector('a h3')) {
          observer.disconnect();
          clearTimeout(timer);
          resolve(container);
        }
      });
      const timer = setTimeout(() => {
        observer.disconnect();
        resolve(findContainer());
      }, MAX_WAIT_MS);
      observer.observe(document.documentElement, { childList: true, subtree: true });
    });
  }

  function getSearchQuery() {
    // The URL is the source of truth; the input may be edited but not submitted.
    const fromUrl = new URLSearchParams(window.location.search).get('q');
    if (fromUrl) return fromUrl.trim();
    const input = document.querySelector('textarea[name="q"], input[name="q"]');
    return input && input.value ? input.value.trim() : '';
  }

  // Google sometimes wraps result links in /url?q=<target>.
  function resolveHref(anchor) {
    const href = anchor.href;
    try {
      const parsed = new URL(href);
      if (/(^|\.)google\./.test(parsed.hostname) && parsed.pathname === '/url') {
        return parsed.searchParams.get('q') || parsed.searchParams.get('url') || href;
      }
    } catch {
      // ignore
    }
    return href;
  }

  function isGoogleHost(domain) {
    return /(^|\.)google\.[a-z.]+$/.test(domain) || domain.endsWith('.googleusercontent.com');
  }

  // Organic results are links that wrap an <h3> title.
  // Results Google shows through its translator ("Traduzido pelo Google")
  // are mapped back to the original URL. Google keeps a hidden copy of the
  // untranslated link in the same block; its title is kept as originalTitle.
  // Some Google variants (e.g. Firefox without a Google login) hide every
  // destination behind an encrypted /goto?url=... redirect; the URL is then
  // rebuilt from the displayed breadcrumb ("https://myanimelist.net › Anime").
  function getOrganicResults(container) {
    const results = [];
    const byUrl = new Map();

    for (const h3 of container.querySelectorAll('a h3')) {
      const anchor = h3.closest('a[href]');
      if (!anchor) continue;
      const block = anchor.closest('.MjjYud') || anchor.closest('.g') || topLevelChild(anchor, container);
      let url = resolveHref(anchor);
      const original = untranslateUrl(url);
      if (original) url = original;
      const citeEl = anchor.querySelector('cite') || (block && block.querySelector('cite'));
      const cite = citeEl ? citeEl.textContent.trim() : '';
      let opaque = false;
      if (isGoogleHost(hostnameOf(url)) && /^\/(goto|url)$/.test(new URL(url).pathname)) {
        const fromCite = parseCiteUrl(cite);
        if (!fromCite) continue;
        url = fromCite;
        opaque = true;
      }
      const domain = hostnameOf(url);
      if (!domain || isGoogleHost(domain)) continue;

      const title = h3.textContent.trim();
      const existing = byUrl.get(url);
      if (existing) {
        if (existing.translated && !original && !existing.originalTitle) {
          existing.originalTitle = title;
        }
        continue;
      }

      const result = {
        url,
        domain,
        title,
        h3,
        anchor,
        cite,
        opaque,
        translated: Boolean(original),
        originalTitle: '',
        element: block,
      };
      byUrl.set(url, result);
      results.push(result);
    }
    return results;
  }

  // Point a translated result at the original page, with its original title.
  function untranslate(result) {
    if (!result || !result.translated) return;
    result.anchor.href = result.url;
    result.anchor.removeAttribute('ping');
    if (result.originalTitle) result.h3.textContent = result.originalTitle;
  }

  function boost(result, container) {
    if (!result) return false;
    untranslate(result);
    return moveToTop(result.element, container);
  }

  // Google's own description of what the query is about (knowledge panel
  // subtitle/description, e.g. "Série de mangá", "Dr. Stone é um mangá...").
  function getPageHints() {
    const parts = [];
    for (const el of document.querySelectorAll('[data-attrid="subtitle"], [data-attrid*="escription"]')) {
      parts.push(el.textContent.slice(0, 300));
    }
    const panel = document.querySelector('#rhs');
    if (panel) parts.push(panel.textContent.slice(0, 400));
    return parts.join(' ');
  }

  function topLevelChild(node, container) {
    let el = node;
    while (el && el.parentElement !== container) el = el.parentElement;
    return el;
  }

  function moveToTop(element, container) {
    if (!element || !container.contains(element)) return false;
    if (container.firstElementChild === element) return true;
    container.prepend(element);
    return true;
  }

  function deriveFallbackQueries(results, query) {
    const queries = [];
    const seen = new Set([query.toLowerCase()]);

    for (const result of results) {
      if (!isAnimeRelated([result.domain], KNOWN_ANIME_DOMAINS)) continue;
      const cleaned = cleanAnimeTitle(result.title);
      if (!cleaned || seen.has(cleaned.toLowerCase())) continue;
      seen.add(cleaned.toLowerCase());
      queries.push(cleaned);
      if (queries.length >= MAX_FALLBACK_QUERIES) break;
    }
    return queries;
  }

  async function resolveEntry(queries) {
    let weak = null;
    for (const query of queries) {
      try {
        const response = await api.runtime.sendMessage({ action: 'findMalUrl', query });
        log('Lookup', query, '->', response);
        if (!response || !response.url) continue;
        if (response.matched) return response;
        if (!weak) weak = response;
      } catch (error) {
        log('Lookup failed for', query, error);
      }
    }
    return weak;
  }

  // Copy the look of a native result so the injected one blends in with
  // Google's current theme (light/dark) instead of hard-coding colors.
  function sampleStyles(results) {
    const sample = results[0];
    const styles = {};
    if (!sample) return styles;
    const h3Style = getComputedStyle(sample.h3);
    styles.title = {
      color: h3Style.color,
      fontSize: h3Style.fontSize,
      fontFamily: h3Style.fontFamily,
      fontWeight: h3Style.fontWeight,
      lineHeight: h3Style.lineHeight,
    };
    const block = sample.element || sample.h3.parentElement;
    const cite = block && block.querySelector('cite');
    if (cite) styles.cite = { color: getComputedStyle(cite).color };
    const snippet = block && block.querySelector('.VwiC3b, [data-sncf]');
    if (snippet) {
      const s = getComputedStyle(snippet);
      styles.snippet = { color: s.color, fontSize: s.fontSize, lineHeight: s.lineHeight };
    }
    return styles;
  }

  function applyStyles(el, styles) {
    if (styles) Object.assign(el.style, styles);
  }

  function describeEntry(entry) {
    const parts = [];
    if (entry.type) parts.push(entry.type);
    if (entry.year) parts.push(String(entry.year));
    if (entry.status) parts.push(entry.status);
    if (entry.score) parts.push(`★ ${entry.score.toFixed(2)}`);
    return parts.join(' · ');
  }

  function createInjectedResult(entry, styles) {
    let displayUrl = entry.url;
    try {
      const parsed = new URL(entry.url);
      const segments = parsed.pathname.split('/').filter(Boolean).slice(0, 2);
      displayUrl = [parsed.hostname, ...segments].join(' › ');
    } catch {
      // keep raw URL
    }

    const wrapper = document.createElement('div');
    wrapper.className = 'MjjYud';
    wrapper.dataset.malBooster = 'injected';
    Object.assign(wrapper.style, {
      margin: '0 0 30px 0', display: 'flex', gap: '16px', alignItems: 'flex-start',
    });
    const body = document.createElement('div');
    body.style.flex = '1';
    body.style.minWidth = '0';
    wrapper.appendChild(body);

    const anchor = document.createElement('a');
    anchor.href = entry.url;
    anchor.style.textDecoration = 'none';
    anchor.style.display = 'block';

    const siteLine = document.createElement('div');
    Object.assign(siteLine.style, {
      display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px',
    });

    const favicon = document.createElement('img');
    favicon.src = 'https://myanimelist.net/favicon.ico';
    favicon.alt = '';
    favicon.width = 18;
    favicon.height = 18;
    favicon.style.borderRadius = '50%';
    siteLine.appendChild(favicon);

    const siteText = document.createElement('div');
    const siteName = document.createElement('div');
    siteName.textContent = 'MyAnimeList';
    siteName.style.fontSize = '14px';
    applyStyles(siteName, styles.snippet && { color: styles.snippet.color });
    const cite = document.createElement('cite');
    cite.textContent = displayUrl;
    Object.assign(cite.style, { fontStyle: 'normal', fontSize: '12px' });
    applyStyles(cite, styles.cite);
    siteText.append(siteName, cite);
    siteLine.appendChild(siteText);
    anchor.appendChild(siteLine);

    const title = document.createElement('h3');
    title.textContent = entry.titleEnglish && entry.titleEnglish !== entry.title
      ? `${entry.title} (${entry.titleEnglish})`
      : entry.title || displayUrl;
    Object.assign(title.style, { margin: '0', fontSize: '20px', fontWeight: '400' });
    applyStyles(title, styles.title);
    anchor.appendChild(title);
    body.appendChild(anchor);

    const meta = describeEntry(entry);
    const synopsis = truncate(entry.synopsis, SNIPPET_MAX_CHARS);
    if (meta || synopsis) {
      const snippet = document.createElement('div');
      Object.assign(snippet.style, { fontSize: '14px', lineHeight: '22px', marginTop: '4px' });
      applyStyles(snippet, styles.snippet);
      if (meta) {
        const metaEl = document.createElement('span');
        metaEl.textContent = synopsis ? `${meta} — ` : meta;
        metaEl.style.opacity = '0.8';
        snippet.appendChild(metaEl);
      }
      if (synopsis) snippet.appendChild(document.createTextNode(synopsis));
      body.appendChild(snippet);
    }

    if (entry.thumbnail) {
      const thumbLink = document.createElement('a');
      thumbLink.href = entry.url;
      thumbLink.setAttribute('aria-hidden', 'true');
      thumbLink.tabIndex = -1;
      const thumb = document.createElement('img');
      thumb.src = entry.thumbnail;
      thumb.alt = '';
      Object.assign(thumb.style, {
        width: '70px', height: '100px', objectFit: 'cover', borderRadius: '8px', display: 'block',
      });
      thumbLink.appendChild(thumb);
      wrapper.appendChild(thumbLink);
    }

    return wrapper;
  }

  async function run() {
    const container = await waitForContainer();
    if (!container) return log('No results container');
    if (container.querySelector('[data-mal-booster]')) return;

    const query = getSearchQuery();
    if (!query) return;

    const results = getOrganicResults(container);
    const urls = results.map((r) => r.url);
    const domains = results.map((r) => r.domain);
    const texts = results.map((r) => `${r.title} ${r.cite}`);
    const action = decideAction({ urls, domains, query, texts, pageHints: getPageHints() });
    log('Query:', query, 'results:', domains, 'action:', action);

    if (action.type === 'boost') {
      log('Boost:', boost(results.find((r) => r.url === action.url), container));
      return;
    }

    if (action.type !== 'inject') return;

    const queries = [action.query, ...deriveFallbackQueries(results, action.query)];
    const entry = await resolveEntry(queries);
    // With only indirect hints that the page is about anime, don't inject a
    // MAL entry whose title doesn't match the query.
    if (entry && entry.url && (entry.matched || action.confidence === 'strong')) {
      // Already on the page under a different URL form (e.g. trailing slug)?
      const existing = results.find((r) => r.url.split(/[?#]/)[0].startsWith(entry.url));
      if (existing && boost(existing, container)) return log('Boosted existing');
      container.prepend(createInjectedResult(entry, sampleStyles(results)));
      log('Injected:', entry.url);
    } else if (action.fallbackUrl) {
      log('Fallback boost:', boost(results.find((r) => r.url === action.fallbackUrl), container));
    }
  }

  run().catch((error) => console.error('[MAL Booster] Unexpected error:', error));
})();
