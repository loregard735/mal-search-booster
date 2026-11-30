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
      confidence: 'strong',
    });
  });

  it('injects with fallback to an existing non-preferred MAL link', () => {
    const urls = ['https://myanimelist.net/news/1234', 'https://crunchyroll.com/naruto'];
    const action = decideAction({ urls, domains: ['crunchyroll.com'], query: 'Naruto' });
    assert.deepEqual(action, {
      type: 'inject',
      query: 'Naruto',
      fallbackUrl: 'https://myanimelist.net/news/1234',
      confidence: 'strong',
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

const {
  cleanSearchQuery,
  hasAnimeIntent,
  wantsManga,
  pickBestJikanEntry,
  isMalUrl,
  truncate,
} = require('../src/mal-booster.js');

describe('MAL URL detection', () => {
  it('only treats myanimelist.net hosts as MAL', () => {
    assert.equal(isMalUrl('https://myanimelist.net/anime/20/Naruto'), true);
    assert.equal(isMalUrl('https://www.reddit.com/r/anime/?ref=myanimelist.net'), false);
  });

  it('does not boost listing pages like /anime/season', () => {
    const urls = ['https://myanimelist.net/anime/season/2024/fall', 'https://crunchyroll.com/x'];
    const action = decideAction({ urls, domains: ['myanimelist.net', 'crunchyroll.com'], query: 'fall anime' });
    assert.equal(action.type, 'inject');
    assert.equal(action.fallbackUrl, 'https://myanimelist.net/anime/season/2024/fall');
  });

  it('matches subdomains of known anime domains', () => {
    assert.equal(isAnimeRelated(['beta.crunchyroll.com'], KNOWN_ANIME_DOMAINS), true);
    assert.equal(isAnimeRelated(['notcrunchyroll.com'], KNOWN_ANIME_DOMAINS), false);
  });

  it('treats explicit "anime" intent in the query as anime-related', () => {
    const action = decideAction({ urls: ['https://example.com'], domains: ['example.com'], query: 'frieren anime' });
    assert.equal(action.type, 'inject');
  });
});

describe('cleanSearchQuery', () => {
  it('removes intent and noise words', () => {
    assert.equal(cleanSearchQuery('naruto anime'), 'naruto');
    assert.equal(cleanSearchQuery('assistir dr stone dublado online'), 'dr stone');
    assert.equal(cleanSearchQuery('one piece episodio 1100'), 'one piece');
    assert.equal(cleanSearchQuery('berserk manga mal'), 'berserk');
  });

  it('keeps season information and falls back when everything is noise', () => {
    assert.equal(cleanSearchQuery('dr stone season 2'), 'dr stone season 2');
    assert.equal(cleanSearchQuery('anime'), 'anime');
  });
});

describe('intent helpers', () => {
  it('detects anime and manga intent', () => {
    assert.equal(hasAnimeIntent('Frieren Anime'), true);
    assert.equal(hasAnimeIntent('frieren'), false);
    assert.equal(wantsManga('berserk manga'), true);
    assert.equal(wantsManga('berserk'), false);
  });
});

describe('pickBestJikanEntry', () => {
  const response = {
    data: [
      { url: 'https://myanimelist.net/anime/1/A', title: 'Something Else' },
      {
        url: 'https://myanimelist.net/anime/16498/Shingeki_no_Kyojin',
        title: 'Shingeki no Kyojin',
        title_english: 'Attack on Titan',
        type: 'TV',
        year: 2013,
        score: 8.55,
      },
    ],
  };

  it('matches on English/alternative titles', () => {
    const result = pickBestJikanEntry('attack on titan', response);
    assert.equal(result.url, 'https://myanimelist.net/anime/16498/Shingeki_no_Kyojin');
    assert.equal(result.matched, true);
    assert.equal(result.year, 2013);
  });

  it('falls back to the first entry as a weak match', () => {
    const result = pickBestJikanEntry('zzz unknown', response);
    assert.equal(result.url, 'https://myanimelist.net/anime/1/A');
    assert.equal(result.matched, false);
  });

  it('returns null for empty or malformed responses', () => {
    assert.equal(pickBestJikanEntry('x', { data: [] }), null);
    assert.equal(pickBestJikanEntry('x', null), null);
  });
});

describe('isGoodMatch with non-ASCII titles', () => {
  it('matches Japanese and accented text', () => {
    assert.equal(isGoodMatch('進撃の巨人', '進撃の巨人'), true);
    assert.equal(isGoodMatch('pokémon', 'Pokémon'), true);
  });
});

describe('truncate', () => {
  it('cuts long text at a word boundary with an ellipsis', () => {
    const out = truncate('word '.repeat(100), 20);
    assert.ok(out.length <= 21);
    assert.ok(out.endsWith('…'));
  });
});

const { pickBestMalPrefixEntry, untranslateUrl } = require('../src/mal-booster.js');

describe('pickBestMalPrefixEntry', () => {
  // Trimmed real response from myanimelist.net/search/prefix.json?type=anime&keyword=dr%20stone
  const response = {
    categories: [{
      type: 'anime',
      items: [
        { id: 40852, name: 'Dr. Stone: Stone Wars', url: 'https://myanimelist.net/anime/40852/Dr_Stone__Stone_Wars', payload: { media_type: 'TV', start_year: 2021, score: '8.15', status: 'Finished Airing' } },
        { id: 38691, name: 'Dr. Stone', url: 'https://myanimelist.net/anime/38691/Dr_Stone', image_url: 'https://cdn.myanimelist.net/x.webp', payload: { media_type: 'TV', start_year: 2019, score: '8.26', status: 'Finished Airing' } },
      ],
    }],
  };

  it('prefers an exact title match over a higher-ranked partial one', () => {
    const r = pickBestMalPrefixEntry('dr stone', response);
    assert.equal(r.url, 'https://myanimelist.net/anime/38691/Dr_Stone');
    assert.equal(r.matched, true);
    assert.equal(r.year, 2019);
    assert.equal(r.score, 8.26);
    assert.equal(r.type, 'TV');
    assert.equal(r.thumbnail, 'https://cdn.myanimelist.net/x.webp');
  });

  it('falls back to a partial match, then to the first item', () => {
    assert.equal(pickBestMalPrefixEntry('stone wars', response).url, 'https://myanimelist.net/anime/40852/Dr_Stone__Stone_Wars');
    const weak = pickBestMalPrefixEntry('senku', response);
    assert.equal(weak.matched, false);
    assert.equal(weak.url, 'https://myanimelist.net/anime/40852/Dr_Stone__Stone_Wars');
  });

  it('returns null for empty or malformed responses', () => {
    assert.equal(pickBestMalPrefixEntry('x', { categories: [] }), null);
    assert.equal(pickBestMalPrefixEntry('x', { errors: [] }), null);
    assert.equal(pickBestMalPrefixEntry('x', null), null);
  });
});

describe('untranslateUrl', () => {
  it('unwraps translate.google.com links', () => {
    assert.equal(
      untranslateUrl('https://translate.google.com/translate?u=https://myanimelist.net/anime/47917/Bocchi_the_Rock&hl=pt&sl=en&tl=pt&client=srp'),
      'https://myanimelist.net/anime/47917/Bocchi_the_Rock',
    );
  });

  it('unwraps *.translate.goog links', () => {
    assert.equal(
      untranslateUrl('https://myanimelist-net.translate.goog/anime/47917/Bocchi_the_Rock?_x_tr_sl=en&_x_tr_tl=pt&_x_tr_hl=pt-BR'),
      'https://myanimelist.net/anime/47917/Bocchi_the_Rock',
    );
    assert.equal(
      untranslateUrl('https://bocchi--the--rock-fandom-com.translate.goog/wiki/X?_x_tr_sl=en'),
      'https://bocchi-the-rock.fandom.com/wiki/X',
    );
  });

  it('returns null for normal links', () => {
    assert.equal(untranslateUrl('https://myanimelist.net/anime/1'), null);
    assert.equal(untranslateUrl('not a url'), null);
  });
});

const { parseCiteUrl, countAnimeMentions } = require('../src/mal-booster.js');

describe('hidden result links (Google /goto redirects)', () => {
  it('parses breadcrumbs into URLs', () => {
    assert.equal(parseCiteUrl('https://www.jiru.com.br › anime'), 'https://www.jiru.com.br/anime');
    assert.equal(parseCiteUrl('https://myanimelist.net › Anime'), 'https://myanimelist.net/anime');
    assert.equal(parseCiteUrl('https://anmtv.com.br › bocchi-the-rock-anime-ganha-d...'), 'https://anmtv.com.br');
    assert.equal(parseCiteUrl('myanimelist.net › manga'), 'https://myanimelist.net/manga');
    assert.equal(parseCiteUrl('JustWatch'), null);
    assert.equal(parseCiteUrl(''), null);
  });

  it('boosts a MAL result known only by its breadcrumb', () => {
    const urls = ['https://crunchyroll.com', 'https://myanimelist.net/anime'];
    assert.deepEqual(decideAction({ urls, domains: ['crunchyroll.com', 'myanimelist.net'], query: 'x' }),
      { type: 'boost', url: 'https://myanimelist.net/anime' });
  });

  it('injects with weak confidence when several results mention anime', () => {
    const domains = ['br.justwatch.com', 'animehajime.com', 'jiru.com.br', 'example.com'];
    const texts = ['Bocchi the Rock! Temporada 1', 'https://animehajime.com', 'Bocchi the Rock! https://www.jiru.com.br › anime', 'x'];
    assert.equal(countAnimeMentions(domains, texts), 2);
    const action = decideAction({ urls: domains.map((d) => `https://${d}`), domains, texts, query: 'Bocchi the Rock' });
    assert.equal(action.type, 'inject');
    assert.equal(action.confidence, 'weak');
  });

  it('does nothing when only one result mentions anime', () => {
    const domains = ['nike.com', 'animehajime.com'];
    const action = decideAction({ urls: domains.map((d) => `https://${d}`), domains, texts: ['', ''], query: 'shoes' });
    assert.equal(action.type, 'none');
  });
});

describe('knowledge panel hints', () => {
  it('treats a knowledge panel describing a manga as strong evidence', () => {
    const domains = ['primevideo.com', 'travessa.com.br'];
    const action = decideAction({
      urls: domains.map((d) => `https://${d}`), domains, query: 'dr stone',
      pageHints: 'Dr. Stone é um mangá japonês escrito por Riichiro Inagaki',
    });
    assert.equal(action.type, 'inject');
    assert.equal(action.confidence, 'strong');
  });
});

const { isUsefulLinkText, queryFromUrl, malSearchUrl } = require('../src/mal-booster.js');

describe('context menu helpers', () => {
  it('rejects link texts that name nothing', () => {
    assert.equal(isUsefulLinkText('clique aqui'), false);
    assert.equal(isUsefulLinkText('Read more'), false);
    assert.equal(isUsefulLinkText('→'), false);
    assert.equal(isUsefulLinkText("Frieren: Beyond Journey's End"), true);
  });

  it('derives a query from a URL slug', () => {
    assert.equal(queryFromUrl('https://www.crunchyroll.com/pt-br/series/GYEXQKJG6/dr-stone?x=1'), 'dr stone');
    assert.equal(queryFromUrl('https://myanimelist.net/anime/47917/Bocchi_the_Rock'), 'Bocchi the Rock');
    assert.equal(queryFromUrl('https://example.com/123'), '');
    assert.equal(queryFromUrl('not a url'), '');
  });

  it('builds MAL search URLs', () => {
    assert.equal(malSearchUrl('anime', 'dr stone'), 'https://myanimelist.net/anime.php?q=dr%20stone&cat=anime');
    assert.equal(malSearchUrl('manga', 'berserk'), 'https://myanimelist.net/manga.php?q=berserk&cat=manga');
  });
});

describe('sharesKeyword', () => {
  const { sharesKeyword } = require('../src/mal-booster.js');
  it('matches on a distinctive shared word only', () => {
    assert.equal(sharesKeyword("Frieren: Beyond Journey's End", 'Sousou no Frieren'), true);
    assert.equal(sharesKeyword('the season of love', 'Season of the Witch'), false);
    assert.equal(sharesKeyword('zzqx nothing matches', 'Dr. Stone'), false);
  });
});

describe('weak matches prefer the base series', () => {
  it('picks the shortest related title when nothing fully matches', () => {
    // Real MAL prefix order for "Frieren: Beyond Journey's End"
    const response = { categories: [{ type: 'anime', items: [
      { name: 'Sousou no Frieren 2nd Season', url: 'https://myanimelist.net/anime/59978/Sousou_no_Frieren_2nd_Season' },
      { name: 'Sousou no Frieren', url: 'https://myanimelist.net/anime/52991/Sousou_no_Frieren' },
      { name: 'Sousou no Frieren: Ougonkyou-hen', url: 'https://myanimelist.net/anime/63816/x' },
    ] }] };
    const r = pickBestMalPrefixEntry("Frieren: Beyond Journey's End", response);
    assert.equal(r.url, 'https://myanimelist.net/anime/52991/Sousou_no_Frieren');
    assert.equal(r.matched, false);
    assert.equal(r.related, true);
  });
});
