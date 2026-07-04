# Context: MAL Search Booster

## Glossary

### Search Surface
The place where the user's search query is entered and results are displayed.
- **Resolved meaning (for this project):** Google's web search results page (`google.com`, `google.co.jp`, and other Google search domains).

### First Result / Boosted Position
The top position within Google's organic (non-paid, non-AI-Overview) search results.
- **Resolved meaning:** The `myanimelist.net` link must occupy position 1 in the organic results list.

### Boost
The action of moving an existing MAL result from a lower organic position to the First Result position.
- **Resolved meaning:** The plugin selects the highest-priority existing MAL link according to the Preferred MAL Link order. If no `/anime/*` or `/manga/*` link exists, Injection is attempted first; only if Injection fails to find a preferred page does the plugin fall back to boosting any other existing MAL link.

### Injection
The action of adding a MAL result to the First Result position when no preferred `myanimelist.net` link is already present on the first page.
- **Resolved meaning:** The plugin queries the Jikan API (a public, unofficial MyAnimeList API) to resolve the Search Query to a `myanimelist.net` URL, then inserts that URL at the First Result position.

### Idempotency
Running the plugin twice on the same page produces the same visible outcome as running it once.
- **Resolved meaning:** If MAL is already in the First Result position, the plugin makes no visible change.

### Search Query
The text the user enters into the Google search box.
- **Resolved meaning:** Any text the user submits to Google, which may be an anime title in English, Japanese (romaji or kana/kanji), or a mix of terms.

### Anime-Related Query
A Search Query that the plugin judges to be about anime, triggering an injection attempt when MAL is absent.
- **Resolved meaning:** A query whose Google results page includes at least one organic link to a Known Anime Domain, or is otherwise classified as anime-related by the plugin's heuristic.

### Known Anime Domain
A domain commonly associated with anime content, used as a heuristic signal that a Search Query is an Anime-Related Query.
- **Resolved meaning:** A conservative allowlist of established, legal anime sites. Initial list:
  - `crunchyroll.com`
  - `animenewsnetwork.com`
  - `anilist.co`
  - `kitsu.io`
  - `funimation.com`
  - `viz.com`
  - `hidive.com`

### Plugin Run Scope
When and how often the plugin executes on a Search Surface.
- **Resolved meaning:** The plugin runs once per Google search results page, after the initial organic results are available. It does not re-run on subsequent dynamic DOM updates, page redirects, or user interactions within the same page.

### Preferred MAL Link
The order in which the plugin selects a MAL URL from existing results or from a Jikan API response.
- **Resolved meaning:** 
  1. `myanimelist.net/anime/*`
  2. `myanimelist.net/manga/*`
  3. Any other `myanimelist.net` link

### Injected Result Presentation
How the plugin displays a MAL result that is added to the First Result position.
- **Resolved meaning:** The injected result should resemble a native Google organic result when feasible. Functionality (occupying the First Result position with a working MAL link) takes priority over visual fidelity.

### Injection Failure
Any situation where the plugin cannot complete an Injection.
- **Resolved meaning:** If no usable MAL URL can be found, the plugin silently leaves the original results unchanged. Failures may be logged to the browser console only when debugging is enabled.
