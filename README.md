# MAL Search Booster

Browser extension that boosts [MyAnimeList](https://myanimelist.net) links to the top of Google search results. Available for **Firefox** and **Chrome**.

## How it works

When you search Google for an anime or manga, the extension:

1. **Boost** — If a MAL entry page (`/anime/<id>` or `/manga/<id>`) already exists in the results, it moves it to the top position (anime preferred over manga).
2. **Inject** — If no MAL entry is present but the search looks anime-related (a known anime domain like Crunchyroll/AniList is in the results, any MAL link is present, or the query says "anime"/"manga"), the extension looks up the matching entry with MyAnimeList's own search (falling back to the [Jikan API](https://jikan.moe/)) and inserts it at the top, with type, year, status, score and cover. Noise words like "assistir", "dublado" or "episodio 12" are stripped before searching, and alternative titles (e.g. "Attack on Titan" ↔ "Shingeki no Kyojin") are considered. Queries containing "manga" search manga first.
   If nothing is found, any other existing MAL link is boosted instead.
3. **Untranslate** — When Google shows the MAL result through its translator ("Traduzido pelo Google"), the boosted result links to the original page with the original title.
4. **Idempotent** — If a MAL link is already in position 1, nothing changes.

### Context menu

Right-click selected text or a link → **Search on MyAnimeList** → **Anime** / **Manga**. The extension looks up the best-matching entry and opens it in a new tab; if there is no confident match it opens MAL's search page instead. For links it uses the link text, or the URL slug when the text says nothing (e.g. "click here" on `crunchyroll.com/series/…/dr-stone` searches "dr stone"). Menu labels follow the browser language (English / Português).

The extension runs once per Google search results page and does not re-run on dynamic DOM updates.

## Install

### Firefox

**From release (recommended):**

1. Download the latest `mal-signed-*.xpi` from the [Releases page](https://github.com/loregard735/mal-search-booster/releases).
2. Open Firefox and navigate to `about:addons`.
3. Click the gear icon → **Install Add-on From File…** and select the downloaded `.xpi`.

**From source:**

```bash
git clone https://github.com/loregard735/mal-search-booster.git
cd mal-search-booster
npx web-ext run     # temporary install in a clean Firefox profile
npx web-ext build   # create an unsigned .zip
```

### Chrome

**From source (load unpacked):**

```bash
git clone https://github.com/loregard735/mal-search-booster.git
cd mal-search-booster
```

```bash
npm run build:chrome   # builds chrome-dist/ (use pack:chrome for a .zip)
```

Then in Chrome:
1. Navigate to `chrome://extensions/`.
2. Enable **Developer mode** (toggle in the top-right).
3. Click **Load unpacked** and select the `chrome-dist/` directory.

## Supported Google domains

The extension runs on `www.google.<tld>/search` for: `com`, `com.br`, `pt`, `co.jp`, `co.uk`, `ca`, `com.au`, `de`, `fr`, `es`, `it`, `nl`, `pl`, `co.in`, `com.mx`, `com.ar`, `cl`, `com.co`, `com.pe`, `ru`, `co.kr`, `com.tw`, `com.hk`, `com.ph`, `co.id`.
Add more in the `matches` list of both manifests.

## Project structure

```
├── src/                        # Shared source (Firefox MV2 + Chrome MV3)
│   ├── background.js           # Background / service worker (cross-browser)
│   ├── content-script.js       # Content script (cross-browser)
│   └── mal-booster.js          # Pure logic module (no browser deps)
├── _locales/                   # Menu labels (en, pt_BR)
├── tests/                      # Unit tests for mal-booster.js
├── scripts/build-chrome.js     # Builds chrome-dist/ from src/ + manifest.chrome.json
├── manifest.json               # Firefox manifest (MV2)
├── manifest.chrome.json        # Chrome manifest (MV3)
└── package.json
```

## Testing

```bash
npm test
```

Uses Node's built-in test runner. The core logic (`src/mal-booster.js`) is a UMD module with no browser dependencies, so it can be tested in Node.

### Debug logging

Logging is off by default. To see what the extension decides on a results page, open the DevTools console on Google and run `localStorage.malBoosterDebug = '1'`, then reload.

## Privacy

- No data collection, no tracking, no analytics.
- The only external requests are to `myanimelist.net/search/prefix.json` (MAL's search) and, as a fallback, `api.jikan.moe` (a public third-party MAL API), and only when injecting a missing MAL result. Only the search query is sent; no cookies.
- Source is fully open — inspect `src/` to verify.

## License

MIT
