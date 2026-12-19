<p align="center">
  <img src="gallery/icon.svg" width="80" height="80" alt="">
</p>

<h1 align="center">Cinema</h1>

<p align="center">
  Play the films and series in your realm's library folder, keep a watchlist, and browse a catalogue of films, series and people in tabs beside your notes.
</p>

<p align="center">
  <a href="https://github.com/nausicaa-io"><img src="https://img.shields.io/badge/Valley-plugin-4163e4" alt="Valley plugin"></a>
  <a href="manifest.json"><img src="https://img.shields.io/badge/dynamic/json?url=https%3A%2F%2Fraw.githubusercontent.com%2Fnausicaa-io%2Fvalley-plugin-cinema%2Fmain%2Fmanifest.json&query=%24.version&label=version&color=4163e4" alt="Version"></a>
  <a href="LICENSE"><img src="https://img.shields.io/github/license/nausicaa-io/valley-plugin-cinema?color=4163e4" alt="License"></a>
</p>

<p align="center">
  <a href="https://github.com/nausicaa-io"><img src="https://github.com/nausicaa-io.png?size=56" width="28" height="28" alt="" align="center"></a>&nbsp;
  A plugin for <a href="https://github.com/valley-app">Valley</a> by <a href="https://github.com/nausicaa-io">nausicaa</a>
</p>

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/downloads.png">
  <img src="gallery/light/downloads.png" alt="Downloads page with the newest film as a banner and shelves of the films and series in the library folder">
</picture>

## Your film folder as a library

**Downloads** turns the films and series in your library folder into a page of posters: the newest title as a banner, then **Recently added**, **Films**, **Series** and **Not identified**. Posters come from a `poster`, `folder` or `cover` image beside the files, and the sidebar counts your titles.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/series.png">
  <img src="gallery/light/series.png" alt="A series from the library folder with its poster as a banner and every episode file ready to play">
</picture>

A series collects its episodes from `S01E01` names or `Season 1` folders and lists every episode file under **Your files**, each with its own play button.

## Every version of a film

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/versions.png">
  <img src="gallery/light/versions.png" alt="A film with two versions, each file tagged with its audio language, subtitles and a note">
</picture>

Keep several files of one film, such as a 4K copy and one with other subtitles. The tag button on a file sets its **Language**, **Subtitles** and **Note**, shown beside the file name, and **Play** asks which version to open when there is more than one.

## Play beside your notes

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/player.png">
  <img src="gallery/light/player.png" alt="A film from the library playing in Valley's video viewer, opened with Play">
</picture>

**Play** opens the file in Valley's video viewer in the same tab, with the timeline, volume and full screen. Cinema never adds, copies or moves your files.

## The catalogue with a TMDB key

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="gallery/dark/settings.png">
  <img src="gallery/light/settings.png" alt="Cinema settings with the TMDB key field, the region, adult titles and the library folder">
</picture>

With a TMDB API key, **Home** shows shelves of trending, popular and upcoming titles, and every film, series, episode and person has its own page with cast, seasons, similar titles, trailers and where to watch in your **Region**. **My list** keeps the titles you want to see, and **Identify** matches a library title that was found wrongly or not at all.

## Your data and the network

- **Your files.** Cinema reads the **Library folder** in your realm (default `.meadow/lounge/entertainment`): `.mp4`, `.m4v`, `.mkv`, `.mov`, `.webm` and `.avi` files named `Title (Year)` or in a `Title (Year)` folder, and episodes named `S01E02` or kept in `Season 1` folders.
- **Stored in your realm.** My list, the matches you picked and each file's language, subtitles and note are kept in `.valley/plugins/data/cinema/cinema.json`.
- **Network.** The library works offline. With a key, Cinema connects to `api.themoviedb.org` for catalogue data and `image.tmdb.org` for posters and pictures, and keeps them in Valley's plugin cache (6 hours for data, 30 days for images). Trailers play in a YouTube player inside Cinema, and where-to-watch data comes from JustWatch through TMDB.
- **Your key.** The TMDB key is checked with TMDB before it is saved, kept in Valley's credential store and sent only to `api.themoviedb.org`.

This product uses the TMDB API but is not endorsed or certified by TMDB.

## Getting started

1. Put your films and series into the library folder, named `Title (Year).mkv` or in a `Title (Year)` folder; series use `Show/Season 1/Show S01E01.mkv`. Choose **Downloads** in the Cinema sidebar to see them.
2. For the catalogue, create a free account on themoviedb.org and copy the API key or API read access token from its Settings → API page.
3. Paste it into Settings → **Cinema** → **TMDB API key** and choose **Save**.

## Settings

Settings → **Cinema**:

| Setting | What it does | Default |
| --- | --- | --- |
| **TMDB API key** | Connects the catalogue; the key is tested before it is saved. | No key saved |
| **Region** | Country for release dates, cinema listings, where to watch and age ratings. | Switzerland |
| **Include adult titles** | Shows titles TMDB marks as adult in search results. | Off |
| **Library folder** | Realm folder that holds your downloaded films and series. | `.meadow/lounge/entertainment` |

## Commands

| Command | Shortcut | What it does |
| --- | --- | --- |
| **Show Cinema** | — | Shows the Cinema sidebar. |
| **Open Cinema** | — | Opens Cinema's Home page. |
| **Show Cinema downloads** | — | Opens the Downloads page of your library. |

On a Cinema page, ⌘F opens its search.

## Films in a note

```cinema
list: my list
style: poster
limit: 12
```

A `cinema` code block shows your watchlist as posters in a note; with a TMDB key it also shows a film, series, episode or person, as described under [Code block](#code-block).

## Troubleshooting

- **Add a TMDB key in Settings → Cinema.** Catalogue pages and code blocks need a key; your library and **Downloads** work without one.
- **TMDB refused this key. Nothing was saved.** Copy the key again from themoviedb.org → Settings → API; both the 32-character API key and the read access token work.
- **TMDB could not be reached.** Catalogue pages need a connection; pages you opened before stay available from the cache.
- **A title is matched to the wrong film.** Open it, choose **Identify** and pick the right title; a match picked by hand is never replaced.

---

## About this repository

This repository owns Cinema's interface, behaviour, dependencies, schemas, tests, translations and compiled releases. It uses Valley manifest API 5 and the injected SDK 8 (vendored `@valley/plugin-sdk` and `@valley/plugin-testkit` 8.11.0, `@valley/plugin-tools` 6.1.0).

This is an external plugin and is not bundled with Valley. An installed copy lives in the realm's `.valley/plugins/packages/github/cinema/` (installed from GitHub) or `.valley/plugins/packages/local/cinema/` (installed from a local package); its data stays in `.valley/plugins/data/cinema/`.

## Installation

Cinema is installed from its GitHub repository. In Valley, open Settings → **Plugins** → **GitHub**, choose **Add plugin**, paste `https://github.com/nausicaa-io/valley-plugin-cinema` into **Repository URL** and choose **Check repository**. Pick a branch under **Branch** (normally `main`) and choose **Install**. The repository includes the compiled plugin, so installation needs neither Git nor npm. Once Cinema is listed in the Valley Community marketplace, it can also be installed from Settings → **Plugins** → **Community** with **Search community**.

Requires Valley desktop 0.1.0 or later and plugin API v5.

## Use in detail

- **Left sidebar**: the Cinema name with the open-page button on top, then Home, Films, Series, My list and **Downloads** (the films and series of your library folder; both show their count) and the film and series genres. Downloads opens the library page: recently added, films, series and not identified titles. Enter in the search field searches the catalogue and your downloads.
- **Page** (main tab): one header row with Home, the page title, the paperclip (attach library files to a film) and search (⌘F). The host's ⋯ menu copies a `valley://` link to the open page and bookmarks it. Home shows a banner and shelves (trending, popular, in cinemas, top rated, coming soon, on the air, your list and your library). A title page has the banner, facts, your files, seasons and episodes, cast and similar titles. ⌘-click or middle-click opens anything in a new tab; the host's back and forward arrows walk the tab's history.
- **Right sidebar** (Properties, beside Info) has three tabs for Cinema tabs. **Details**: poster, rating and votes, release, runtime, seasons and episodes, age rating, status, genres, director or creators, writers, original title and language, spoken languages, countries, studios or networks, budget and box office, links (TMDB, IMDb, trailer, website), where to watch in your region (stream, rent, buy; data from JustWatch via TMDB), keywords and your files. On list pages it summarises the library instead. **Cast & crew**: the whole cast with roles, then the crew by department. **Reviews**: TMDB reviews with author, rating and date, folded with Read more, English ones when your language has none.
- **People**: every cast and crew member (title page, episode page, Properties) and every director or creator opens a person page: portrait, birth and death with age, place of birth, biography (Read more), Known for, titles of theirs in your library, then their whole acting and crew filmography (All / Films / Series, newest first, with roles). Properties → Details shows the person's facts and links.
- **Episodes**: a click on an episode opens its page: the still as banner, show, season and episode, air date, runtime, rating, overview, Play (when the library has it), the show, trailer, guest stars, crew, stills, previous and next, and the whole season with the current episode marked. The play button on an episode's still plays it straight away.
- **Trailers** play inside Cinema, over the page, in a YouTube player (Escape, × or a click beside it closes; ↗ opens YouTube). Title pages, episode pages, Properties and the footer start them.
- **Footer details** (pick them in Properties → Info): title, year, rating, runtime, age rating, genres, seasons, In library, Play and Trailer buttons, and library titles, films, series, episodes, not identified, library size, My list and the TMDB connection. Defaults: title, rating, In library, titles.
- Each Cinema tab remembers its page, so restored tabs reopen where they were.
- **Play** opens the local file in Valley's video viewer. Episodes the library holds are marked and play from the episode list.
- **Attach files to a film**: Cinema never adds, copies or moves files; downloads go into the library folder by hand. The paperclip beside search picks the film (the open film page's, one from My list, or a TMDB search, where "Title 1999" prefers that year) and one or more video files the library folder already holds (unidentified ones first, a filter once there are many), each with its audio language (the film's original language by default), subtitles and a note (4K, director's cut, …). Every attached file belongs to that film whatever its name says. A film with several files asks which one Play should open; each file's language, subtitles and note show in Your files and can be changed there (the tag button).
- **Identify**: Cinema looks each library title up on TMDB once. When it is wrong or missing, open the title (or Not identified), search and pick the right one; a picked match is never replaced automatically.

## Code block

A ` ```cinema ` block draws films, series, episodes and people from TMDB in a note. A click opens the title in Cinema (⌘-click: a new tab); cards also offer Play (when the library has it), Open in Cinema, My list and Trailer.

```cinema
film: Sintel (2010)
```

| Key | Meaning |
| --- | --- |
| `film:` / `series:` / `title:` or a bare first line | The title to search for; `Name (Year)` or `year:` narrows it. `title:` searches films and series. |
| `id:` with `type: film` or `series`, or `movie/45745`, `series/37680` | A TMDB id instead of a search. |
| `season:` + `episode:` | With a series: one episode (still, air date, runtime, overview, Play). |
| `person:` | A person: portrait, department, birth, Known for, biography. |
| `titles:` (a list), `films:`, `series:` (lists) | Several titles; each line a name, `Name (Year)` or an id path. |
| `list: my list` | Your watchlist; `type:` filters films or series. Drawn without a TMDB key in `poster` or `inline` style. |
| `style:` | `card` (default for one title), `poster` (default for lists) or `inline` (a small chip in the text). |
| `show:` (a list or comma-separated) | Card lines: `facts`, `tagline`, `overview`, `genres`, `crew`, `cast`, `where` (where to watch in your region, JustWatch via TMDB). Default: facts, overview, genres, crew, cast. |
| `limit:` | At most this many titles of a list (1–40). |

Blocks with catalogue data end with the TMDB attribution; inline chips carry it in their tooltip. Without a TMDB key a block says so and opens Settings.

## Settings in detail

- **TMDB API key**: a free API key (32 characters) or API read access token from themoviedb.org → Settings → API. It is tried against TMDB before it is kept, stored in Valley's credential store and only ever sent to `api.themoviedb.org`. Without it the library still works.
- **Region** (a country picked by name, default Switzerland) for cinema listings, release dates and age ratings; **Include adult titles** for search.
- **Library folder** (realm-relative, default `.meadow/lounge/entertainment`).

## Library folder layout

```text
<library folder>/
├── Movies/Sintel (2010)/Sintel (2010).mkv        a film in its own folder
├── Movies/Tears.of.Steel.2012.720p.WEB.mp4       release names are cleaned
├── Series/Pioneer One/poster.jpg                 used when TMDB has no match
└── Series/Pioneer One/Season 1/Pioneer One S01E01.mkv
```

Films: `Title (Year).ext`, `Title.Year.junk.ext` or a `Title (Year)` folder. Episodes: `SxxEyy` or `1x02` in the name, or a numbered file in a `Season N` / `Staffel N` folder. Videos: `.mp4 .m4v .mkv .mov .webm .avi`. Posters: `poster`, `folder` or `cover` `.jpg/.jpeg/.png/.webp` beside the files or in the title folder. Dot folders inside the library are skipped.

## Data

- `cinema.json` in the plugin data folder: `myList` (watchlist), `matches` (library key → TMDB title, `null` when TMDB found nothing, `manual: true` when picked by hand) and `files` (realm path → `language`, `subtitles`, `note` and, for files added with +, the film's library key, title and year).
- Plugin cache: TMDB answers (6 h, title pages 24 h) and images (30 days). Clearing it loses nothing.

## Build

```bash
npm install
npm test
npm run typecheck
npm run check
```

`npm run check` builds `runtime/`. For a local copy, install by copying `manifest.json`, `config.json`, `icon.svg`, `LICENSE`, `README.md` and `runtime/` into a realm's `.valley/plugins/packages/local/cinema/`.

## License

MIT — see [LICENSE](LICENSE).
