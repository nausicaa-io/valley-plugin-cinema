# Cinema rules

- Read `README.md` before changes. Cinema reaches Valley only through the injected SDK `api`, its `manifest.json`/`config.json` declarations and interop: no app internals, no `window.valley`, no other plugin's files.
- Cinema is Valley's own design. Never copy code, styles, artwork or wording from a streaming service, and never name one anywhere in this repository.
- It is "realm" everywhere, never the older word.
- Surfaces: `cinema.panel` (left sidebar, Catalogue | Library switch, `panel-header`, `.search-field-row`), `cinema.page` (main workspace, one 38px header row: Home, centred title, search beside the host menu) and `cinema.settings`. Valley look: neutral surfaces, 6px card corners, no card shadows, accent only on the primary button and selection.
- Properties tabs (`src/ui/Properties.tsx`) come through `METADATA_PANEL_SEGMENT_V1` with `pluginSurfaces: ['main_workspace']` and data-URI icons; they use the host `props-info-table` rows inside `api.ui.ScrollPanel` with `data-plugin-widget-layout="fill"`. The page and the sidebar request a title with the same `detailQuery()` so one answer serves both. Show the JustWatch credit wherever where-to-watch data appears.
- Hidden settings use only the JSON-schema keywords Valley's manifest validator accepts (a package test lists them): `maxProperties` made 1.1.0 an invalid install (22 Nov).
- Every TMDB request, the credential and every image download live in the backend (`src/backend/`). The UI never sees the key and never calls `api.network`; a package test enforces this. Requests go only to the paths and parameters listed in `src/backend/tmdb.ts`.
- A key is tried against TMDB under a scratch credential before it is kept; a rejected key never replaces the saved one. v3 keys travel as the `api_key` query parameter, read access tokens as a bearer header.
- Show the TMDB attribution sentence wherever catalogue data appears (page footers and Settings), as TMDB's terms require. No TMDB logo.
- Raw TMDB JSON never leaves `src/model/tmdb.ts`; views use the normalized cards and details.
- Saved state is one JSON document, `cinema.json`, in the plugin data folder (`CinemaState` in `src/model/state.ts`); never a SQL dataset. A manual match (`manual: true`) or a `null` match is never replaced by the automatic search.
- The library comes from one scoped index observation of the library folder (`createIndexObserver` with `pathPrefix`); nothing polls. File naming rules live in `src/model/filename.ts` with tests.
- Playback opens the file with `api.workspace.openFile`; Cinema has no player of its own.
- Five complete catalogs (en, de, es, fr, zh-CN), German with real umlauts and Swiss "ss". Plurals use `plural()` with `.one`/`.other` keys.
- Fixtures are synthetic or public-domain/open titles; never personal media.
- Comments and this file cite decisions by date only, for example "(22 Nov)".
