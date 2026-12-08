# Cinema

Films and series for Valley: a catalogue from [TMDB](https://www.themoviedb.org) in shelves and title pages, a watchlist, and the films and episodes you keep in a realm folder, played in Valley's video viewer.

## Use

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

## Settings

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

`npm run check` builds `runtime/`. Install by copying `manifest.json`, `config.json`, `icon.svg`, `LICENSE`, `README.md` and `runtime/` into a realm's `.valley/plugins/packages/local/cinema/`.

This product uses the TMDB API but is not endorsed or certified by TMDB.
