# AMO listing — MAL Search Booster

Everything needed to publish **MAL Search Booster** on addons.mozilla.org (listed channel).
Copy each field into the Developer Hub form. English is the default locale; Portuguese (pt-BR) is
an optional translation (Developer Hub › Edit Product Page › language selector).

- **Upload file:** `web-ext-artifacts/mal_search_booster-1.6.1.zip` (built with `npm run build`)
- **Add-on ID:** `mal-search-booster@example.com` (existing add-on; submit as a *new version*)
- **Version:** 1.6.1 (1.5.0 and 1.6.0 were already used on the unlisted channel; versions can't repeat, across channels too)

---

## 1. Submitting

1. https://addons.mozilla.org/developers/addons → **MAL Search Booster** → **New Version** (not "Submit a New Add-on", since the ID already exists).
2. **How to distribute:** *On this site* (listed).
3. Upload `mal_search_booster-1.6.1.zip`. Validation should pass with 0 errors/warnings.
4. **Source code:** answer **No**. The code isn't minified, bundled or transpiled.
5. Fill in the product page (section 2) and version notes (section 6).
6. Submit. Automatic validation is immediate; human review can take a few hours to a few days.

---

## 2. Product page

### Name
```
MAL Search Booster
```

### Add-on URL (slug)
```
mal-search-booster
```

### Summary (max 250 characters)

**English**
```
Searching Google for an anime or manga? MAL Search Booster puts the MyAnimeList page at the top of the results, and adds a right-click "Search on MyAnimeList" menu for any selected text or link.
```

**Português (pt-BR)**
```
Pesquisou um anime ou mangá no Google? O MAL Search Booster coloca a página do MyAnimeList no topo dos resultados e adiciona o menu "Pesquisar no MyAnimeList" ao clicar com o botão direito em textos e links.
```

### Description

**English**
```
When you search Google for an anime or manga you are usually looking for its MyAnimeList page, but Google tends to fill the first results with streaming and shopping sites. MAL Search Booster fixes that.

<b>On Google search results</b>
<ul>
<li><b>Boost:</b> if a MyAnimeList entry is already among the results, it is moved to the top.</li>
<li><b>Inject:</b> if it isn't there but the search is about anime or manga, the extension finds the matching MyAnimeList entry and adds it as the first result, with cover, type, year, status and score.</li>
<li><b>No machine translation:</b> MyAnimeList results that Google shows through its translator open the original page with the original title.</li>
<li>Follows Google's light and dark themes.</li>
</ul>

<b>Right-click menu</b>
Select any text, or right-click a link, then choose <i>Search on MyAnimeList › Anime</i> or <i>Manga</i>. The best match opens in a new tab, or MyAnimeList's search page if there is no confident match. For links with generic text ("click here"), the title is taken from the link address.

<b>Privacy</b>
No accounts, no tracking, no analytics. The only data sent anywhere is the search text (your Google query, or the text/link you chose in the menu), sent to MyAnimeList's public search and, as a fallback, to the Jikan API to find the matching entry. No cookies are sent.

Works on Google in many countries (google.com, google.com.br, google.pt, google.co.uk, google.co.jp and more).

Open source: https://github.com/loregard735/mal-search-booster

MAL Search Booster is an independent project and is not affiliated with, endorsed by or sponsored by MyAnimeList.
```

**Português (pt-BR)**
```
Quando você pesquisa um anime ou mangá no Google, normalmente quer a página do MyAnimeList, mas o Google costuma encher os primeiros resultados com sites de streaming e lojas. O MAL Search Booster resolve isso.

<b>Nos resultados do Google</b>
<ul>
<li><b>Destaque:</b> se a página do MyAnimeList já estiver nos resultados, ela é movida para o topo.</li>
<li><b>Inserção:</b> se não estiver, mas a pesquisa for sobre anime ou mangá, a extensão encontra a página certa no MyAnimeList e a adiciona como primeiro resultado, com capa, tipo, ano, status e nota.</li>
<li><b>Sem tradução automática:</b> resultados do MyAnimeList que o Google mostra traduzidos abrem a página original, com o título original.</li>
<li>Acompanha os temas claro e escuro do Google.</li>
</ul>

<b>Menu do botão direito</b>
Selecione qualquer texto, ou clique com o botão direito num link, e escolha <i>Pesquisar no MyAnimeList › Anime</i> ou <i>Mangá</i>. A melhor correspondência abre numa nova aba, ou a página de busca do MyAnimeList se não houver uma correspondência confiável. Em links com texto genérico ("clique aqui"), o título é tirado do endereço do link.

<b>Privacidade</b>
Sem contas, sem rastreamento, sem estatísticas de uso. O único dado enviado é o texto da pesquisa (sua busca no Google, ou o texto/link escolhido no menu), para a busca pública do MyAnimeList e, como alternativa, para a API Jikan, apenas para encontrar a página correspondente. Nenhum cookie é enviado.

Funciona no Google de vários países (google.com, google.com.br, google.pt, google.co.uk, google.co.jp e outros).

Código aberto: https://github.com/loregard735/mal-search-booster

O MAL Search Booster é um projeto independente e não é afiliado, endossado nem patrocinado pelo MyAnimeList.
```

### Categories
- **Firefox:** *Search Tools* (primary). *Other* if a second slot is offered.

### Tags (optional)
```
anime, manga, myanimelist, google, search
```

### Icon
Upload `icons/icon-512.png` (AMO crops/resizes it; at least 128×128). The same icon is already in the package's manifest.

### Screenshots
Upload the files in `docs/screenshots/` with these captions:

| File | Caption (EN) | Legenda (pt-BR) |
|---|---|---|
| `google-inject.png` | MyAnimeList added as the first Google result, with cover, type, year, status and score. | MyAnimeList adicionado como primeiro resultado do Google, com capa, tipo, ano, status e nota. |
| `context-menu.png` *(to capture, see below)* | Right-click any text or link → Search on MyAnimeList → Anime / Manga. | Botão direito em qualquer texto ou link → Pesquisar no MyAnimeList → Anime / Mangá. |

`context-menu.png` still has to be taken by hand: select an anime title on any page, right-click,
hover **Pesquisar no MyAnimeList** so the Anime/Mangá submenu shows, and capture with
Win+Shift+S. Save it as `docs/screenshots/context-menu.png`. AMO recommends 1280×800; smaller is accepted.

### Additional details

| Field | Value |
|---|---|
| Homepage | `https://github.com/loregard735/mal-search-booster` |
| Support site | `https://github.com/loregard735/mal-search-booster/issues` |
| Support email | *(optional; leave empty, or use an address you're OK making public)* |
| License | MIT License |
| Requires payment / non-free | No |
| Experimental | No |

---

## 3. Privacy policy

AMO asks for a privacy policy because the add-on declares data transmission (`searchTerms`, `websiteContent`).
Paste in Developer Hub › **Edit Product Page › Privacy Policy**.

```
MAL Search Booster — Privacy Policy

MAL Search Booster does not collect, store or sell personal data, has no accounts, and contains no analytics or tracking.

What is sent, and why
To find the MyAnimeList entry that matches what you are looking for, the extension sends only the search text:
- on Google search result pages: your search query;
- when you use the right-click "Search on MyAnimeList" menu: the text you selected, or the text/address of the link you right-clicked.

Where it is sent
- MyAnimeList's public search endpoint (myanimelist.net/search/prefix.json);
- as a fallback, the public Jikan API (api.jikan.moe), an unofficial MyAnimeList API.
Requests are made without cookies or credentials. These services receive the request like any website you visit (including your IP address) and are governed by their own privacy policies:
- MyAnimeList: https://myanimelist.net/about/privacy_policy
- Jikan: https://jikan.moe

What stays on your device
Lookup results are cached in memory for up to 30 minutes to avoid repeated requests, and discarded when the browser closes. Nothing is written to disk or sent to the developer.

Contact
https://github.com/loregard735/mal-search-booster/issues
```

---

## 4. Data collection (manifest)

`browser_specific_settings.gecko.data_collection_permissions.required = ["searchTerms", "websiteContent"]`

- **searchTerms:** the Google query is sent to MyAnimeList/Jikan to find the entry.
- **websiteContent:** text selected on a page (or link text/URL) is sent when the user uses the right-click menu.

Firefox shows these at install time. Both are *required* because the core features don't work without them.

---

## 5. Notes to reviewer

Paste in **Notes to Reviewer** on the version page.

```
Thanks for reviewing! Plain, unminified source; no build step and no third-party libraries. Source: https://github.com/loregard735/mal-search-booster

Files:
- src/mal-booster.js: pure logic (no browser APIs), unit-tested with Node (npm test).
- src/content-script.js: runs only on www.google.<tld>/search pages; reorders/inserts a result in the page DOM. No remote code, no eval, no innerHTML from remote data (DOM built with createElement/textContent).
- src/background.js: does the lookups and the context menu.

Network requests (background script only, credentials: 'omit'):
- https://myanimelist.net/search/prefix.json?type=anime|manga&keyword=<query>&v=1 (MyAnimeList's public autocomplete search)
- https://api.jikan.moe/v4/anime|manga?q=<query> (fallback)
Only the search text is sent (declared as searchTerms / websiteContent).

Permissions:
- host permissions for the two endpoints above;
- menus: the "Search on MyAnimeList" context menu (contexts: selection, link).

How to test:
1. Search Google for "dr stone" or "bocchi the rock": a MyAnimeList result appears/moves to the top of the organic results.
2. Select any anime title on a page (e.g. "Frieren"), right-click → Search on MyAnimeList → Anime: the MyAnimeList entry opens in a new tab.
3. Right-click a link to an anime page (e.g. a Crunchyroll series link) → Search on MyAnimeList → Anime.
Debug logging can be enabled on Google with: localStorage.malBoosterDebug = '1'
```

---

## 6. Version notes (release notes for 1.6.1)

**English**
```
- First version on addons.mozilla.org.
- New icon.
- Declares the data the add-on sends (search text) in Firefox's install prompt.
```

**Português (pt-BR)**
```
- Primeira versão no addons.mozilla.org.
- Ícone novo.
- Declara no aviso de instalação do Firefox o dado que a extensão envia (texto da pesquisa).
```

---

## 7. After approval

- Users who installed the `.xpi` from GitHub don't get automatic updates; they should reinstall once from AMO.
- Future versions: bump `version` in `manifest.json`, `npm run build`, upload as a new version (listed).
