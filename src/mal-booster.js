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
  function isMalEntry(url, kind) {
    if (!isMalUrl(url)) return false;
    try {
      return new RegExp(`^/${kind}/\\d+(/|$)`).test(new URL(url).pathname);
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

  function decideAction({ urls, domains, query }) {
    const entryUrl = findEntryMalLink(urls);
    if (entryUrl) {
      return { type: 'boost', url: entryUrl };
    }

    const anyMalUrl = urls.find(isMalUrl) || null;
    const animeRelated = isAnimeRelated(domains, KNOWN_ANIME_DOMAINS)
      || Boolean(anyMalUrl)
      || hasAnimeIntent(query);

    if (animeRelated) {
      return {
        type: 'inject',
        query: query,
        fallbackUrl: anyMalUrl,
      };
    }

    return { type: 'none' };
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
      matched,
    };
  }

  // Picks the first Jikan entry (Jikan already sorts by relevance) whose
  // title or any alternative title matches the query; otherwise the first
  // entry, flagged as a weak match.
  function pickBestJikanEntry(query, response) {
    if (!response || !Array.isArray(response.data)) return null;
    const entries = response.data.filter((e) => e && e.url);
    if (entries.length === 0) return null;

    const good = entries.find((entry) =>
      entryTitles(entry).some((title) => isGoodMatch(query, title)));
    return good ? toResult(good, true) : toResult(entries[0], false);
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
    parseMalLinkFromJikanResponse,
    cleanAnimeTitle,
    isGoodMatch,
    truncate,
  };
}));
