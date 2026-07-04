const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const {
  isAnimeRelated,
  findPreferredMalLink,
  decideAction,
  parseMalLinkFromJikanResponse,
  cleanAnimeTitle,
  isGoodMatch,
  KNOWN_ANIME_DOMAINS,
} = require('../src/mal-booster.js');

describe('isAnimeRelated', () => {
  it('returns true when a known anime domain is present', () => {
    const domains = ['wikipedia.org', 'crunchyroll.com', 'example.com'];
    assert.equal(isAnimeRelated(domains, KNOWN_ANIME_DOMAINS), true);
  });

  it('returns false for unrelated domains', () => {
    const domains = ['wikipedia.org', 'example.com', 'amazon.com'];
    assert.equal(isAnimeRelated(domains, KNOWN_ANIME_DOMAINS), false);
  });
});

describe('findPreferredMalLink', () => {
  it('prefers /anime/ over /manga/ over other MAL links', () => {
    const urls = [
      'https://myanimelist.net/news/1234',
      'https://myanimelist.net/manga/21/Naruto',
      'https://myanimelist.net/anime/20/Naruto',
    ];
    assert.equal(findPreferredMalLink(urls), 'https://myanimelist.net/anime/20/Naruto');
  });

  it('falls back to /manga/ when no /anime/ link exists', () => {
    const urls = [
      'https://myanimelist.net/news/1234',
      'https://myanimelist.net/manga/21/Naruto',
    ];
    assert.equal(findPreferredMalLink(urls), 'https://myanimelist.net/manga/21/Naruto');
  });

  it('falls back to any MAL link when no anime or manga page exists', () => {
    const urls = [
      'https://myanimelist.net/news/1234',
      'https://example.com',
    ];
    assert.equal(findPreferredMalLink(urls), 'https://myanimelist.net/news/1234');
  });

  it('returns null when no MAL links are present', () => {
    const urls = ['https://example.com', 'https://wikipedia.org/wiki/Naruto'];
    assert.equal(findPreferredMalLink(urls), null);
  });
});

describe('decideAction', () => {
  it('boosts a preferred /anime/ MAL link', () => {
    const urls = ['https://example.com', 'https://myanimelist.net/anime/20/Naruto'];
    const action = decideAction({ urls, domains: ['example.com'], query: 'Naruto' });
    assert.deepEqual(action, { type: 'boost', url: 'https://myanimelist.net/anime/20/Naruto' });
  });

  it('injects when no preferred MAL link exists but query is anime-related', () => {
    const urls = ['https://example.com', 'https://crunchyroll.com/naruto'];
    const action = decideAction({ urls, domains: ['example.com', 'crunchyroll.com'], query: 'Naruto' });
    assert.deepEqual(action, {
      type: 'inject',
      query: 'Naruto',
      fallbackUrl: null,
    });
  });

  it('injects with fallback to an existing non-preferred MAL link', () => {
    const urls = ['https://myanimelist.net/news/1234', 'https://crunchyroll.com/naruto'];
    const action = decideAction({ urls, domains: ['crunchyroll.com'], query: 'Naruto' });
    assert.deepEqual(action, {
      type: 'inject',
      query: 'Naruto',
      fallbackUrl: 'https://myanimelist.net/news/1234',
    });
  });

  it('does nothing when no MAL link exists and query is not anime-related', () => {
    const urls = ['https://example.com', 'https://wikipedia.org/wiki/Naruto'];
    const action = decideAction({ urls, domains: ['example.com', 'wikipedia.org'], query: 'Naruto' });
    assert.deepEqual(action, { type: 'none' });
  });
});

describe('parseMalLinkFromJikanResponse', () => {
  it('returns the MAL URL and title from a Jikan anime response', () => {
    const response = {
      data: [{ url: 'https://myanimelist.net/anime/20/Naruto', title: 'Naruto' }],
    };
    assert.deepEqual(parseMalLinkFromJikanResponse(response), {
      url: 'https://myanimelist.net/anime/20/Naruto',
      title: 'Naruto',
    });
  });

  it('returns null when data is empty', () => {
    const response = { data: [] };
    assert.equal(parseMalLinkFromJikanResponse(response), null);
  });

  it('returns null for malformed responses', () => {
    assert.equal(parseMalLinkFromJikanResponse(null), null);
    assert.equal(parseMalLinkFromJikanResponse({}), null);
  });
});

describe('isGoodMatch', () => {
  it('returns true when all query words appear in the title', () => {
    assert.equal(isGoodMatch('Dr. STONE', 'Dr. Stone'), true);
    assert.equal(isGoodMatch('naruto', 'Naruto'), true);
    assert.equal(isGoodMatch('attack on titan', 'Attack on Titan'), true);
  });

  it('returns false when query words are missing from the title', () => {
    assert.equal(isGoodMatch('doctor stone', 'Stone'), false);
  });

  it('returns true when either side is empty (cannot judge)', () => {
    assert.equal(isGoodMatch('', 'Stone'), true);
    assert.equal(isGoodMatch('naruto', ''), true);
  });
});

describe('cleanAnimeTitle', () => {
  it('removes streaming service suffixes', () => {
    assert.equal(cleanAnimeTitle('Dr. Stone | Watch on Crunchyroll'), 'Dr. Stone');
    assert.equal(cleanAnimeTitle('Attack on Titan | Netflix'), 'Attack on Titan');
    assert.equal(cleanAnimeTitle('Dr. STONE em português brasileiro'), 'Dr. STONE');
  });

  it('removes encyclopedia and official site suffixes', () => {
    assert.equal(cleanAnimeTitle('Naruto - Wikipedia'), 'Naruto');
    assert.equal(cleanAnimeTitle('One Piece Official Site'), 'One Piece');
  });

  it('leaves clean titles unchanged', () => {
    assert.equal(cleanAnimeTitle('Fullmetal Alchemist: Brotherhood'), 'Fullmetal Alchemist: Brotherhood');
  });
});
