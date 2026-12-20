# Cinema

## Your film and series library

Play the films and series in your realm's library folder, keep a watchlist, and browse a catalogue of films, series and people in tabs beside your notes.

![Downloads page with the newest film as a banner and shelves of the films and series in the library folder](gallery/dark/downloads.png)

## Your film folder as a library

**Downloads** turns the films and series in your library folder into a page of posters: the newest title as a banner, then **Recently added**, **Films**, **Series** and **Not identified**. Posters come from a `poster`, `folder` or `cover` image beside the files, and the sidebar counts your titles.

![A series from the library folder with its poster as a banner and every episode file ready to play](gallery/dark/series.png)

A series collects its episodes from `S01E01` names or `Season 1` folders and lists every episode file under **Your files**, each with its own play button.

## Every version of a film

![A film with two versions, each file tagged with its audio language, subtitles and a note](gallery/dark/versions.png)

Keep several files of one film, such as a 4K copy and one with other subtitles. The tag button on a file sets its **Language**, **Subtitles** and **Note**, shown beside the file name, and **Play** asks which version to open when there is more than one.

## Play beside your notes

![A film from the library playing in Valley's video viewer, opened with Play](gallery/dark/player.png)

**Play** opens the file in Valley's video viewer in the same tab, with the timeline, volume and full screen. Cinema never adds, copies or moves your files.

## The catalogue with a TMDB key

![Cinema settings with the TMDB key field, the region, adult titles and the library folder](gallery/dark/settings.png)

With a TMDB API key, **Home** shows shelves of trending, popular and upcoming titles, and every film, series, episode and person has its own page with cast, seasons, similar titles, trailers and where to watch in your **Region**. **My list** keeps the titles you want to see, and **Identify** matches a library title that was found wrongly or not at all.

## Your data and the network

- **Your files.** Cinema reads the **Library folder** in your realm (default `.meadow/lounge/entertainment`): `.mp4`, `.m4v`, `.mkv`, `.mov`, `.webm` and `.avi` files named `Title (Year)` or in a `Title (Year)` folder, and episodes named `S01E02` or kept in `Season 1` folders.
- **Stored in your realm.** My list, the matches you picked and each file's language, subtitles and note are kept in `.valley/plugins/data/cinema/cinema.json`.
- **Network.** The library works offline. With a key, Cinema connects to `api.themoviedb.org` for catalogue data and `image.tmdb.org` for posters and pictures, and keeps them in Valley's plugin cache (6 hours for data, 30 days for images). Trailers play in a YouTube player inside Cinema, and where-to-watch data comes from JustWatch through TMDB.
- **Your key.** The TMDB key is checked with TMDB before it is saved, kept in Valley's credential store and sent only to `api.themoviedb.org`.

This product uses the TMDB API but is not endorsed or certified by TMDB.

[repository]: https://github.com/nausicaa-io/valley-plugin-cinema
