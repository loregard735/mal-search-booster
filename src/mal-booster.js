// Pure logic for the MAL Search Booster extension.
// This module has no browser dependencies and can be unit-tested in Node.
// UMD wrapper lets it run as a CommonJS module in Node and as a global in the
// browser (content script, Firefox background page, Chrome service worker).

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MalBooster = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const MAL_HOST = 'myanimelist.net';

  // Conservative allowlist of legal anime/manga sites. Subdomains match too
  // (e.g. "beta.crunchyroll.com" matches "crunchyroll.com").
  const KNOWN_ANIME_DOMAINS = [
    'crunchyroll.com',
    'animenewsnetwork.com',
    'anilist.co',
    'kitsu.io',
    'kitsu.app',
    'funimation.com',
    'viz.com',
    'hidive.com',
    'anime-planet.com',
    'anidb.net',
    'livechart.me',
    'mangaupdates.com',
    'mangadex.org',
  ];

  // Words in a query that explicitly signal anime/manga intent.
  const INTENT_WORDS = ['anime', 'manga', 'manhwa', 'manhua', 'myanimelist'];

  // Words that help Google but only add noise to a MAL title search.
  const NOISE_WORDS = [
    'anime', 'manga', 'myanimelist', 'mal',
    'assistir', 'ver', 'watch', 'online', 'download', 'torrent',
    'dublado', 'legendado', 'dub', 'sub', 'dubbed', 'subbed', 'hd',
    'wiki', 'crunchyroll', 'netflix',
    'episodios', 'episódios', 'episodio', 'episódio', 'episodes', 'episode', 'ep',
  ];

  function hostnameOf(url) {
    try {
      return new URL(url).hostname.toLowerCase().replace(/^www\./, '');
    } catch {
      return '';
    }
  }

  function domainMatches(domain, knownDomain) {
    return domain === knownDomain || domain.endsWith('.' + knownDomain);
  }

  function isAnimeRelated(domains, knownDomains) {
    return domains.some((domain) =>
      knownDomains.some((known) => domainMatches(domain, known)));
  }

  function isMalUrl(url) {
    return domainMatches(hostnameOf(url), MAL_HOST);
  }

  // Entry pages look like /anime/20/Naruto or /manga/21/Naruto.
  // Listing pages such as /anime/season/2024/fall are not entries.
  // A bare /anime or /manga comes from Google's breadcrumb for entry pages
  // ("https://myanimelist.net › Anime") when the real link is hidden.
  function isMalEntry(url, kind) {
    if (!isMalUrl(url)) return false;
    try {
      return new RegExp(`^/${kind}(/\\d+(/|$)|/?$)`).test(new URL(url).pathname);
    } catch {
      return false;
    }
  }

  function findEntryMalLink(urls) {
    return urls.find((url) => isMalEntry(url, 'anime'))
      || urls.find((url) => isMalEntry(url, 'manga'))
      || null;
  }

  function findPreferredMalLink(urls) {
    return findEntryMalLink(urls) || urls.find(isMalUrl) || null;
  }

  function tokenize(text) {
    return String(text || '')
      .toLowerCase()
      .normalize('NFKC')
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter(Boolean);
  }

  function hasAnimeIntent(query) {
    return tokenize(query).some((word) => INTENT_WORDS.includes(word));
  }

  function wantsManga(query) {
    return /\b(manga|manhwa|manhua|light novel|novel)\b/i.test(String(query || ''));
  }

  // Strips intent/noise words ("naruto anime assistir" -> "naruto") and
  // episode markers ("episodio 12"). Falls back to the original query if
  // nothing meaningful would be left.
  function cleanSearchQuery(query) {
    const original = String(query || '').trim();
    const withoutEpisodes = original.replace(
      /\b(episodios?|episódios?|episodes?|ep)\.?\s*\d+\b/giu,
      ' ',
    );
    const kept = withoutEpisodes
      .split(/\s+/)
      .filter((word) => word && !NOISE_WORDS.includes(word.toLowerCase()));
    const cleaned = kept.join(' ').trim();
    return cleaned || original;
  }

  const MENTION_WORDS = ['anime', 'animes', 'manga', 'mangá', 'mangás', 'mangas', 'manhwa', 'otaku'];

  // How many results look anime-related by their domain, title or
  // breadcrumb (e.g. "animehajime.com", "... anime ganha dublagem", "› animes").
  function countAnimeMentions(domains, texts) {
    let count = 0;
    const n = Math.max(domains.length, texts.length);
    for (let i = 0; i < n; i++) {
      const domain = domains[i] || '';
      if (/anime|manga|otaku/.test(domain) || tokenize(texts[i]).some((w) => MENTION_WORDS.includes(w))) {
        count++;
      }
    }
    return count;
  }

  // `texts` (optional) holds each result's title + breadcrumb, index-aligned
  // with `domains`; `pageHints` (optional) is Google's own description of the
  // topic (knowledge panel). confidence is 'strong' when a known anime site,
  // a MAL link, an explicit "anime"/"manga" in the query or a knowledge panel
  // calling it anime/manga is present, and 'weak' when only several results
  // mention anime.
  function decideAction({ urls, domains, query, texts = [], pageHints = '' }) {
    const entryUrl = findEntryMalLink(urls);
    if (entryUrl) {
      return { type: 'boost', url: entryUrl };
    }

    const anyMalUrl = urls.find(isMalUrl) || null;
    const strong = isAnimeRelated(domains, KNOWN_ANIME_DOMAINS)
      || Boolean(anyMalUrl)
      || hasAnimeIntent(query)
      || tokenize(pageHints).some((w) => MENTION_WORDS.includes(w));
    const weak = !strong && countAnimeMentions(domains, texts) >= 2;

    if (strong || weak) {
      return {
        type: 'inject',
        query: query,
        fallbackUrl: anyMalUrl,
        confidence: strong ? 'strong' : 'weak',
      };
    }

    return { type: 'none' };
  }

  // Parses Google's displayed breadcrumb ("https://www.jiru.com.br › anime",
  // "myanimelist.net › Anime") into a URL. Truncated segments are dropped.
  function parseCiteUrl(text) {
    const parts = String(text || '').split('›').map((p) => p.trim()).filter(Boolean);
    if (parts.length === 0) return null;
    let origin = parts[0].replace(/\s.*$/, '');
    if (!/^https?:\/\//i.test(origin)) origin = 'https://' + origin;
    const segments = [];
    for (const part of parts.slice(1)) {
      if (/(\.\.\.|…)$/.test(part)) break;
      segments.push(encodeURIComponent(part.toLowerCase()));
    }
    try {
      const url = new URL(origin);
      if (!url.hostname.includes('.')) return null;
      return `${url.protocol}//${url.hostname}${segments.length ? '/' + segments.join('/') : ''}`;
    } catch {
      return null;
    }
  }

  function entryTitles(entry) {
    const titles = [entry.title, entry.title_english, entry.title_japanese];
    if (Array.isArray(entry.title_synonyms)) titles.push(...entry.title_synonyms);
    if (Array.isArray(entry.titles)) {
      for (const t of entry.titles) if (t && t.title) titles.push(t.title);
    }
    return titles.filter(Boolean);
  }

  function isGoodMatch(query, title) {
    const queryWords = tokenize(query);
    const titleWords = tokenize(title);
    if (queryWords.length === 0 || titleWords.length === 0) return true;
    return queryWords.every((qw) => titleWords.includes(qw));
  }

  function toResult(entry, matched) {
    return {
      url: entry.url,
      title: entry.title || '',
      titleEnglish: entry.title_english || '',
      type: entry.type || '',
      year: entry.year || (entry.aired && entry.aired.prop && entry.aired.prop.from
        ? entry.aired.prop.from.year : null)
        || (entry.published && entry.published.prop && entry.published.prop.from
          ? entry.published.prop.from.year : null),
      score: typeof entry.score === 'number' ? entry.score : null,
      synopsis: entry.synopsis || '',
      thumbnail: (entry.images && entry.images.jpg && entry.images.jpg.image_url) || '',
      matched,
    };
  }

  function isExactMatch(query, title) {
    const q = tokenize(query).join(' ');
    return q.length > 0 && q === tokenize(title).join(' ');
  }

  // Search APIs already sort by relevance. Prefer an entry whose title (or
  // any alternative title) equals the query, then one containing every query
  // word, then the first entry, flagged as a weak match.
  // ("dr stone" -> "Dr. Stone", not the higher-ranked "Dr. Stone: Stone Wars")
  function pickBest(query, entries, titlesOf) {
    if (entries.length === 0) return null;
    const exact = entries.find((e) => titlesOf(e).some((t) => isExactMatch(query, t)));
    if (exact) return { entry: exact, matched: true };
    const good = entries.find((e) => titlesOf(e).some((t) => isGoodMatch(query, t)));
    if (good) return { entry: good, matched: true };
    // No full match: among entries sharing a distinctive word, the shortest
    // title is usually the base series ("Sousou no Frieren", not its
    // "2nd Season"). Still flagged as not matched.
    const related = entries.filter((e) => titlesOf(e).some((t) => sharesKeyword(query, t)));
    if (related.length > 0) {
      const shortest = (e) => Math.min(...titlesOf(e).map((t) => t.length));
      const base = related.reduce((a, b) => (shortest(b) < shortest(a) ? b : a));
      return { entry: base, matched: false, related: true };
    }
    return { entry: entries[0], matched: false, related: false };
  }

  function pickBestJikanEntry(query, response) {
    if (!response || !Array.isArray(response.data)) return null;
    const best = pickBest(query, response.data.filter((e) => e && e.url), entryTitles);
    return best ? { ...toResult(best.entry, best.matched), related: Boolean(best.related) } : null;
  }

  // MyAnimeList's own autocomplete endpoint:
  // https://myanimelist.net/search/prefix.json?type=anime&keyword=...&v=1
  function pickBestMalPrefixEntry(query, response) {
    if (!response || !Array.isArray(response.categories)) return null;
    const items = [];
    for (const category of response.categories) {
      if (category && Array.isArray(category.items)) items.push(...category.items);
    }
    const best = pickBest(query, items.filter((i) => i && i.url && isMalUrl(i.url)),
      (i) => [i.name].filter(Boolean));
    if (!best) return null;
    const { entry, matched, related } = best;
    const payload = entry.payload || {};
    const score = parseFloat(payload.score);
    return {
      url: entry.url,
      title: entry.name || '',
      titleEnglish: '',
      type: payload.media_type || '',
      year: Number(payload.start_year) || null,
      score: Number.isFinite(score) && score > 0 ? score : null,
      status: payload.status || '',
      synopsis: '',
      thumbnail: entry.image_url || entry.thumbnail_url || '',
      matched,
      related: Boolean(related),
    };
  }

  // Google shows some results through its translator. Returns the original
  // URL for translate.google.*/translate?u=... and *.translate.goog links,
  // or null when the URL is not a translation proxy.
  function untranslateUrl(url) {
    let parsed;
    try {
      parsed = new URL(url);
    } catch {
      return null;
    }
    const host = parsed.hostname.toLowerCase();
    if (/^translate\.google\./.test(host) && parsed.pathname === '/translate') {
      return parsed.searchParams.get('u') || null;
    }
    if (host.endsWith('.translate.goog')) {
      const encoded = host.slice(0, -'.translate.goog'.length);
      const originalHost = encoded.split('--').map((part) => part.replace(/-/g, '.')).join('-');
      for (const key of [...parsed.searchParams.keys()]) {
        if (key.startsWith('_x_tr_')) parsed.searchParams.delete(key);
      }
      const search = parsed.searchParams.toString();
      return `https://${originalHost}${parsed.pathname}${search ? '?' + search : ''}${parsed.hash}`;
    }
    return null;
  }

  function parseMalLinkFromJikanResponse(response) {
    if (!response || !Array.isArray(response.data) || response.data.length === 0) {
      return null;
    }
    const first = response.data[0];
    if (!first || !first.url) return null;
    return { url: first.url, title: first.title || '' };
  }

  function cleanAnimeTitle(title) {
    const suffixPatterns = [
      /\s*\|\s*Watch on .*$/i,
      /\s*\|\s*.*$/i, // generic "| Service" suffix
      /\s*-?\s*Wikipedia$/i,
      /\s*Official Site$/i,
      /\s*Official Website$/i,
      /\s*\|\s*Official$/i,
      /\s+em\s+português(\s+brasileiro)?$/i,
      /\s+em\s+español$/i,
      /\s+en\s+español$/i,
      /\s+in\s+english$/i,
      /\s*\(dub\)$/i,
      /\s*\(sub\)$/i,
      /\s+Assistir\s+.*$/i,
      /\s+Watch\s+.*$/i,
    ];

    let cleaned = String(title || '').trim();
    for (const pattern of suffixPatterns) {
      cleaned = cleaned.replace(pattern, '').trim();
    }
    return cleaned;
  }

  // Link texts that don't name anything ("here", "leia mais", "→").
  function isUsefulLinkText(text) {
    const words = tokenize(text);
    if (words.join('').length < 3) return false;
    const generic = ['here', 'click', 'clique', 'aqui', 'link', 'more', 'mais', 'read', 'leia',
      'see', 'veja', 'ver', 'watch', 'assistir', 'assista', 'open', 'abrir', 'details', 'detalhes'];
    return !words.every((w) => generic.includes(w));
  }

  // Best-effort title from a URL slug:
  // https://www.crunchyroll.com/series/GYEXQKJG6/dr-stone -> "dr stone"
  function queryFromUrl(url) {
    let segments;
    try {
      segments = new URL(url).pathname.split('/').filter(Boolean).map((seg) => {
        try {
          return decodeURIComponent(seg);
        } catch {
          return seg;
        }
      });
    } catch {
      return '';
    }
    for (let i = segments.length - 1; i >= 0; i--) {
      const seg = segments[i].replace(/\.(html?|php|aspx?)$/i, '');
      if (/^\d+$/.test(seg)) continue; // numeric id
      if (/^[A-Z0-9]{6,}$/.test(seg)) continue; // opaque id like GYEXQKJG6
      if (!/[-_]/.test(seg) && !/^[a-z]{3,}$/i.test(seg)) continue;
      const words = seg.split(/[-_+]+/).filter((w) => w && !/^\d+$/.test(w));
      if (words.join('').length >= 3) return words.join(' ');
    }
    return '';
  }

  const STOP_WORDS = ['the', 'and', 'of', 'no', 'wa', 'ga', 'wo', 'to', 'de', 'do', 'da', 'a', 'o',
    'season', 'part', 'temporada', 'movie', 'film'];

  // True when a distinctive (4+ letters, non-stopword) query word appears
  // in the title.
  function sharesKeyword(query, title) {
    const titleWords = tokenize(title);
    return tokenize(query).some((w) => w.length >= 4 && !STOP_WORDS.includes(w)
      && titleWords.includes(w));
  }

  function malSearchUrl(kind, query) {
    const type = kind === 'manga' ? 'manga' : 'anime';
    return `https://myanimelist.net/${type}.php?q=${encodeURIComponent(query)}&cat=${type}`;
  }

  function truncate(text, max) {
    const s = String(text || '').replace(/\s+/g, ' ').trim();
    if (s.length <= max) return s;
    const cut = s.slice(0, max);
    const lastSpace = cut.lastIndexOf(' ');
    return (lastSpace > max * 0.6 ? cut.slice(0, lastSpace) : cut) + '…';
  }

  return {
    KNOWN_ANIME_DOMAINS,
    hostnameOf,
    isAnimeRelated,
    isMalUrl,
    findPreferredMalLink,
    decideAction,
    hasAnimeIntent,
    wantsManga,
    cleanSearchQuery,
    pickBestJikanEntry,
    pickBestMalPrefixEntry,
    untranslateUrl,
    parseCiteUrl,
    countAnimeMentions,
    parseMalLinkFromJikanResponse,
    cleanAnimeTitle,
    isGoodMatch,
    truncate,
    isUsefulLinkText,
    queryFromUrl,
    malSearchUrl,
    sharesKeyword,
  };
}));
