# MAL Search Booster

Firefox extension that boosts [MyAnimeList](https://myanimelist.net) links to the top of Google search results.

## How it works

When you search Google for an anime or manga, the extension:

1. **Boost** — If a `myanimelist.net` link already exists in the results, it moves it to the top position. Priority: `/anime/*` > `/manga/*` > any other MAL link.
2. **Inject** — If no MAL link is present but the search looks anime-related (based on presence of known anime domains like Crunchyroll, AniList, etc.), the extension queries the [Jikan API](https://jikan.moe/) to find the matching MAL entry and inserts it at the top.
3. **Idempotent** — If a MAL link is already in position 1, nothing changes.

The extension runs once per Google search results page and does not re-run on dynamic DOM updates.

## Install

### From release (recommended)

1. Download the latest `mal-signed-*.xpi` from the [Releases page](https://github.com/loregard735/mal-search-booster/releases).
2. Open Firefox and navigate to `about:addons`.
3. Click the gear icon → **Install Add-on From File…** and select the downloaded `.xpi`.

### From source

```bash
git clone https://github.com/loregard735/mal-search-booster.git
cd mal-search-booster
```

Then use [`web-ext`](https://github.com/mozilla/web-ext) to run or build:

```bash
npx web-ext run     # temporary install in a clean Firefox profile
npx web-ext build   # create an unsigned .zip
```

## Supported Google domains

The extension works on these Google search surfaces:

- `google.com`
- `google.co.jp`
- `google.co.uk`
- `google.ca`
- `google.com.au`
- `google.de`
- `google.fr`
- `google.co.in`
- `google.com.br`
- `google.ru`

## Testing

```bash
npm test
```

Uses Node's built-in test runner. The core logic (`src/mal-booster.js`) is a UMD module with no browser dependencies, so it can be tested in Node.

## Privacy

- No data collection, no tracking, no analytics.
- The only external request is to `api.jikan.moe` (a public third-party MyAnimeList API) when injecting a missing MAL result.
- Source is fully open — inspect `src/` to verify.

## License

MIT
