// Pure logic for the MAL Search Booster extension.
// This module has no browser dependencies and can be unit-tested in Node.
// UMD wrapper lets it run as a CommonJS module in Node and as a global in Firefox.

(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.MalBooster = factory();
  }
}(typeof self !== 'undefined' ? self : this, function () {
  const KNOWN_ANIME_DOMAINS = [
    'crunchyroll.com',
    'animenewsnetwork.com',
    'anilist.co',
    'kitsu.io',
    'funimation.com',
    'viz.com',
    'hidive.com',
  ];

  function isAnimeRelated(domains, knownDomains) {
    return domains.some((domain) => knownDomains.includes(domain));
  }

  function findPreferredMalLink(urls) {
    const malUrls = urls.filter((url) => url.includes('myanimelist.net'));
    if (malUrls.length === 0) return null;

    const anime = malUrls.find((url) => /myanimelist\.net\/anime\//.test(url));
    if (anime) return anime;

    const manga = malUrls.find((url) => /myanimelist\.net\/manga\//.test(url));
    if (manga) return manga;

    return malUrls[0];
  }

  function findEntryMalLink(urls) {
    const anime = urls.find((url) => /myanimelist\.net\/anime\//.test(url));
    if (anime) return anime;

    const manga = urls.find((url) => /myanimelist\.net\/manga\//.test(url));
    return manga || null;
  }

  function decideAction({ urls, domains, query }) {
    const entryUrl = findEntryMalLink(urls);
    if (entryUrl) {
      return { type: 'boost', url: entryUrl };
    }

    const anyMalUrl = urls.find((url) => url.includes('myanimelist.net'));
    const animeRelated = isAnimeRelated(domains, KNOWN_ANIME_DOMAINS) || Boolean(anyMalUrl);

    if (animeRelated) {
      return {
        type: 'inject',
        query: query,
        fallbackUrl: anyMalUrl || null,
      };
    }

    return { type: 'none' };
  }

  function parseMalLinkFromJikanResponse(response) {
    if (!response || !Array.isArray(response.data) || response.data.length === 0) {
      return null;
    }
    const first = response.data[0];
    if (!first || !first.url) return null;
    return { url: first.url, title: first.title || '' };
  }

  function isGoodMatch(query, title) {
    const normalize = (s) =>
      String(s).toLowerCase().replace(/[^\w\s]/g, ' ').split(/\s+/).filter(Boolean);
    const queryWords = normalize(query);
    const titleWords = normalize(title);
    if (queryWords.length === 0 || titleWords.length === 0) return true;
    return queryWords.every((qw) => titleWords.includes(qw));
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

    let cleaned = title.trim();
    for (const pattern of suffixPatterns) {
      cleaned = cleaned.replace(pattern, '').trim();
    }
    return cleaned;
  }

  return {
    KNOWN_ANIME_DOMAINS,
    isAnimeRelated,
    findPreferredMalLink,
    decideAction,
    parseMalLinkFromJikanResponse,
    cleanAnimeTitle,
    isGoodMatch,
  };
}));
