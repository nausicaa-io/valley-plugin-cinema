/**
 * Cinema's stylesheet. Shared chrome comes from the sandbox style contract
 * (`panel-header`, `panel-tool-btn`, `search-field-row`, `search-field`,
 * `settings-*`); these rules lay out Cinema's own page, shelves and cards with
 * Valley's tokens: neutral surfaces, 6px card corners, no shadows.
 */
export const CSS = `
.cn-panel, .cn-page { font-family:var(--interface-font); color:var(--text-color); }

/* ---- Left sidebar ---- */
.cn-panel { display:flex; flex-direction:column; height:100%; min-height:0; overflow:hidden; }
.cn-nav { flex:1; min-height:0; overflow-y:auto; overscroll-behavior:contain; padding:4px 5px 12px; display:flex; flex-direction:column; gap:1px; }
.cn-nav-row { display:flex; align-items:center; gap:8px; flex:none; height:28px; box-sizing:border-box; padding:0 8px 0 7px; border:none; border-radius:var(--radius-sm);
  background:transparent; color:var(--text-secondary); font:inherit; font-size:var(--small-font-size); text-align:left; cursor:pointer; }
.cn-nav-row:hover { background:var(--hover-bg); color:var(--text-color); }
.cn-nav-row.selected, .cn-nav-row.selected:hover { background:var(--accent-tint-bg); color:var(--title-color); }
.cn-nav-icon { display:inline-grid; place-items:center; width:16px; height:16px; flex:none; color:var(--text-tertiary); }
.cn-nav-icon svg { width:15px; height:15px; }
.cn-nav-row.selected .cn-nav-icon { color:var(--title-color); }
.cn-nav-label { flex:1; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cn-nav-count { flex:none; color:var(--text-tertiary); font-size:var(--smaller-font-size); font-variant-numeric:tabular-nums; }
.cn-nav-section { flex:none; margin:12px 0 2px; padding:0 8px; color:var(--text-tertiary); font-size:var(--smaller-font-size); font-weight:var(--font-semi-bold, 600); text-transform:uppercase; letter-spacing:.04em; }
.cn-filter-head { display:flex; align-items:center; justify-content:space-between; gap:8px; }
.cn-filter-clear { padding:0 4px; border:none; border-radius:var(--radius-sm); background:transparent; color:var(--text-secondary); font:inherit; text-transform:none; letter-spacing:0; font-weight:400; cursor:pointer; }
.cn-filter-clear:hover { background:var(--hover-bg); color:var(--title-color); }
.cn-range-value { color:var(--text-secondary); font-weight:400; text-transform:none; letter-spacing:0; font-variant-numeric:tabular-nums; }
.cn-range { position:relative; flex:none; height:24px; margin:0 16px; cursor:pointer; touch-action:none; }
.cn-range-track, .cn-range-fill { position:absolute; top:50%; height:var(--slider-track-size, 2px); transform:translateY(-50%); border-radius:1px; pointer-events:none; }
.cn-range-track { left:0; right:0; background:var(--container-color-light); }
.cn-range-fill { background:var(--accent-color); }
.cn-range-thumb { position:absolute; top:50%; width:var(--slider-thumb-size, 12px); height:var(--slider-thumb-size, 12px); transform:translate(-50%, -50%); border-radius:50%; background:var(--accent-color); outline:none; }
.cn-range-thumb:focus-visible { box-shadow:0 0 0 3px var(--accent-tint-bg); }
.cn-year-row { flex:none; display:flex; align-items:center; gap:6px; padding:0 2px; }
.cn-year-field { flex:1; min-width:0; }
.cn-year-field .select-field { width:100%; min-width:0; }
.cn-year-dash { flex:none; color:var(--text-tertiary); }
.cn-genre-chips { flex:none; display:flex; flex-wrap:wrap; gap:4px; padding:6px 2px 0; }
.cn-genre-chip { height:24px; padding:0 10px; border:1px solid var(--border-light); border-radius:999px; background:transparent; color:var(--text-secondary);
  font:inherit; font-size:var(--small-font-size); white-space:nowrap; cursor:pointer; }
.cn-genre-chip:hover { background:var(--hover-bg); color:var(--title-color); }
.cn-genre-chip.selected, .cn-genre-chip.selected:hover { border-color:transparent; background:var(--accent-tint-bg); color:var(--title-color); }
.cn-nav-note { margin:8px 2px 0; padding:8px; border:1px solid var(--border-light); border-radius:var(--radius-sm); background:transparent; color:var(--text-secondary);
  font:inherit; font-size:var(--smaller-font-size); line-height:1.4; text-align:left; cursor:pointer; }
.cn-nav-note:hover { background:var(--hover-bg); color:var(--title-color); }

/* ---- Page ---- */
.cn-page { position:relative; display:flex; flex-direction:column; height:100%; min-height:0; background:var(--surface-color-alt); }
.cn-scroll { flex:1; min-height:0; overflow-y:auto; overflow-x:hidden; container-type:inline-size; }
.cn-header { position:relative; display:flex; align-items:center; flex:none; height:var(--app-bar-height); box-sizing:border-box;
  border-bottom:var(--chrome-border-width, 1px) solid var(--border-light); padding:0 var(--space-button) 0 var(--space-row); background:var(--surface-color-alt);
  font-size:0.8125rem; color:var(--text-secondary); user-select:none; }
.cn-header-title { position:absolute; left:50%; transform:translateX(-50%); display:flex; align-items:center; gap:7px; min-width:0;
  max-width:max(0px, calc(100% - 2 * (var(--plugin-navigation-offset, 60px) + var(--space-button, 8px) + var(--shell-control-toolbar, 26px))));
  color:var(--title-color); font-weight:600; }
.cn-header-icon { display:grid; place-items:center; flex:none; color:var(--text-tertiary); font-size:14px; }
.cn-header-text { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cn-header-btn { position:absolute; top:50%; transform:translateY(-50%); display:flex; align-items:center; justify-content:center;
  width:var(--shell-control-toolbar, 26px); height:var(--shell-control-toolbar, 26px); padding:0; border:none; border-radius:var(--shell-control-radius, 6px);
  background:transparent; color:var(--text-secondary); cursor:pointer; }
.cn-header-btn:hover { background:var(--hover-bg); color:var(--title-color); }
.cn-header-btn svg { width:15px; height:15px; }
.cn-header-home { left:calc(var(--plugin-navigation-offset, 60px) + var(--space-button, 8px)); }
.cn-header-search-btn { right:calc(var(--plugin-actions-offset, 36px) + var(--space-button, 8px) + 2px); }
.cn-header-add-btn { right:calc(var(--plugin-actions-offset, 36px) + var(--space-button, 8px) + 4px + var(--shell-control-toolbar, 26px)); }
.cn-header-search, .cn-header-search:is(:hover, :focus-within) { position:absolute; top:50%; transform:translateY(-50%);
  left:calc(var(--plugin-navigation-offset, 60px) + var(--space-button, 8px) + var(--shell-control-toolbar, 26px) + var(--space-1, 4px));
  right:calc(var(--plugin-actions-offset, 36px) + var(--space-button, 8px) + 2px + var(--shell-control-toolbar, 26px) + var(--space-1, 4px));
  width:auto; height:var(--search-field-height); box-sizing:border-box; border:none; border-radius:0; outline:none; background:transparent; box-shadow:none; }

.cn-body { display:flex; flex-direction:column; gap:26px; padding:18px 28px 36px; min-width:0; }
.cn-hero + .cn-body { padding-top:6px; }

/* ---- Hero ---- */
.cn-hero { position:relative; display:flex; align-items:flex-end; min-height:clamp(300px, 52vh, 540px); overflow:hidden; isolation:isolate; }
.cn-hero-plain { min-height:clamp(220px, 34vh, 340px); }
.cn-hero-art { position:absolute; inset:0; z-index:-2; width:100%; height:100%; object-fit:cover; object-position:center 20%; }
.cn-hero-shade { position:absolute; inset:0; z-index:-1;
  background:linear-gradient(90deg, var(--surface-color-alt) 0%, color-mix(in srgb, var(--surface-color-alt) 82%, transparent) 32%, color-mix(in srgb, var(--surface-color-alt) 20%, transparent) 62%, transparent 82%),
    linear-gradient(0deg, var(--surface-color-alt) 0%, color-mix(in srgb, var(--surface-color-alt) 40%, transparent) 26%, transparent 52%); }
.cn-hero-plain .cn-hero-shade { background:var(--container-color-light); }
.cn-hero-body { display:flex; flex-direction:column; gap:10px; max-width:min(620px, 92%); padding:28px 28px 26px; }
.cn-hero-kind { display:flex; align-items:center; gap:6px; color:var(--text-secondary); font-size:var(--smaller-font-size); font-weight:600; letter-spacing:.06em; text-transform:uppercase; }
.cn-hero-kind svg { width:13px; height:13px; }
.cn-hero-title { margin:0; color:var(--title-color); font-size:clamp(26px, 3.6vw, 42px); font-weight:700; line-height:1.08; letter-spacing:-.01em; }
.cn-hero-tagline { margin:0; color:var(--text-secondary); font-style:italic; }
.cn-hero-facts { display:flex; flex-wrap:wrap; align-items:center; gap:6px 14px; color:var(--text-secondary); font-size:var(--small-font-size); font-variant-numeric:tabular-nums; }
.cn-hero-overview { margin:0; display:-webkit-box; -webkit-line-clamp:4; -webkit-box-orient:vertical; overflow:hidden; color:var(--text-color); line-height:1.55; }
.cn-hero-actions { display:flex; flex-wrap:wrap; gap:8px; margin-top:6px; }

.cn-rating { display:inline-flex; align-items:center; gap:4px; color:var(--text-secondary); }
.cn-rating svg { width:12px; height:12px; color:var(--tint-yellow-text, #c99a2e); }
.cn-pill { display:inline-flex; align-items:center; gap:4px; height:20px; padding:0 8px; border-radius:999px; background:var(--accent-tint-bg); color:var(--accent-tint-text, var(--title-color)); font-size:var(--smaller-font-size); font-weight:600; }
.cn-pill svg { width:11px; height:11px; }
.cn-cert { padding:0 5px; border:1px solid var(--border-medium); border-radius:3px; font-size:var(--smaller-font-size); line-height:16px; }

.cn-button { display:inline-flex; align-items:center; gap:7px; height:32px; padding:0 14px; border:none; border-radius:6px;
  background:var(--container-color-light); color:var(--title-color); font:inherit; font-size:var(--small-font-size); font-weight:600; cursor:pointer; white-space:nowrap; }
.cn-button:hover { background:var(--hover-bg); }
.cn-button svg { width:14px; height:14px; flex:none; }
.cn-button.primary { background:var(--accent-color); color:var(--accent-button-text, #fff); }
.cn-button.primary:hover { filter:brightness(1.08); }
.cn-button:disabled { opacity:.55; cursor:default; }
.cn-button span { overflow:hidden; text-overflow:ellipsis; max-width:320px; }

/* ---- Shelves and cards ---- */
.cn-shelf { display:flex; flex-direction:column; gap:8px; min-width:0; }
.cn-shelf-head { display:flex; align-items:center; gap:8px; min-height:22px; }
.cn-shelf-title, .cn-section-title { margin:0; padding:0; border:none; background:none; color:var(--title-color); font:inherit; font-size:15px; font-weight:650; }
.cn-shelf-title.link { display:inline-flex; align-items:center; gap:2px; cursor:pointer; }
.cn-shelf-title.link svg { width:15px; height:15px; color:var(--text-tertiary); opacity:0; transition:opacity .15s, transform .15s; }
.cn-shelf-title.link:hover svg { opacity:1; transform:translateX(2px); }
.cn-shelf-frame { position:relative; margin:0 -28px; }
.cn-shelf-track { display:flex; gap:12px; overflow-x:auto; overflow-y:hidden; padding:2px 28px 6px; scroll-snap-type:x proximity; scroll-padding:0 28px; scrollbar-width:none; }
.cn-shelf-track::-webkit-scrollbar { display:none; }
.cn-shelf-track > * { scroll-snap-align:start; }
.cn-shelf-rest { flex:none; scroll-snap-align:none; }
.cn-shelf-arrow { position:absolute; top:0; bottom:44px; z-index:2; display:grid; place-items:center; width:28px; padding:0; border:none;
  background:color-mix(in srgb, var(--surface-color-alt) 78%, transparent); color:var(--title-color); cursor:pointer; opacity:0; transition:opacity .15s; }
.cn-shelf-arrow svg { width:20px; height:20px; }
.cn-shelf-arrow.start { left:0; }
.cn-shelf-arrow.end { right:0; }
.cn-shelf-frame:hover .cn-shelf-arrow, .cn-shelf-arrow:focus-visible { opacity:1; }

.cn-card { display:flex; flex-direction:column; gap:3px; flex:none; width:142px; padding:0; border:none; background:none; color:inherit; font:inherit; text-align:left; cursor:pointer; }
.cn-card-wide { width:250px; }
.cn-card-art { position:relative; display:block; aspect-ratio:2 / 3; overflow:hidden; border-radius:6px; background:var(--container-color-light); }
.cn-card-wide .cn-card-art { aspect-ratio:16 / 9; }
.cn-art { display:block; width:100%; height:100%; object-fit:cover; transition:transform .25s ease; }
.cn-card:hover .cn-art { transform:scale(1.04); }
.cn-card:focus-visible { outline:none; }
.cn-card:focus-visible .cn-card-art { outline:var(--focus-ring-width, 2px) solid var(--focus-ring-color, var(--accent-color)); outline-offset:2px; }
.cn-card-title { margin-top:4px; overflow:hidden; color:var(--text-color); font-size:var(--small-font-size); font-weight:550; text-overflow:ellipsis; white-space:nowrap; }
.cn-card-sub { overflow:hidden; color:var(--text-tertiary); font-size:var(--smaller-font-size); text-overflow:ellipsis; white-space:nowrap; }
.cn-card-marks { position:absolute; top:6px; right:6px; display:flex; gap:4px; }
.cn-mark { display:grid; place-items:center; width:22px; height:22px; border-radius:5px; background:color-mix(in srgb, var(--surface-color-alt) 86%, transparent); color:var(--title-color); }
.cn-mark svg { width:12px; height:12px; }
.cn-card-loading { cursor:default; }
.cn-card-loading .cn-card-art { animation:cn-pulse 1.4s ease-in-out infinite; }
@keyframes cn-pulse { 50% { opacity:.55; } }
@keyframes cn-fade-in { from { opacity:0; } }
.cn-pending { background:var(--container-color-light); animation:cn-pulse 1.4s ease-in-out infinite; }
.cn-card-art > .cn-pending { position:absolute; inset:0; }
.cn-fact .cn-skel + .cn-skel { margin-top:6px; }
.cn-skel { display:block; flex:none; max-width:100%; border-radius:4px; background:var(--container-color-light); animation:cn-pulse 1.4s ease-in-out infinite; }
.cn-art, .cn-hero-art:is(img), .cn-person-art img, .cn-episode-art img, .cn-still img, .cn-person-portrait img, .cn-props-poster img, .cn-props-portrait img, .cn-props-thumb img { animation:cn-fade-in .24s ease-out; }
.cn-hero-skeleton .cn-hero-body { width:min(620px, 92%); }
.cn-person-intro-skeleton { flex:1; gap:10px; }
.cn-props-skeleton { display:flex; flex-direction:column; gap:14px; padding:4px 12px 12px; }
.cn-props-skeleton-lines { display:flex; flex:1; flex-direction:column; gap:8px; padding-top:4px; }
.cn-props-skeleton-row { display:flex; flex-direction:column; gap:6px; }
.cn-hero-skeleton .cn-hero-actions { display:flex; gap:8px; }
.cn-episode-loading { cursor:default; pointer-events:none; }
.cn-episode-loading .cn-episode-body { display:flex; flex-direction:column; gap:8px; padding-top:4px; }
.cn-hero-plain .cn-button:not(.primary) { background:var(--surface-color-alt); }
.cn-hero-plain .cn-button:not(.primary):hover { background:var(--hover-bg); }
.cn-placeholder { display:flex; flex-direction:column; align-items:center; justify-content:center; gap:10px; width:100%; height:100%; box-sizing:border-box; padding:12px;
  color:var(--text-tertiary); font-size:var(--small-font-size); font-weight:600; line-height:1.3; text-align:center; overflow:hidden; }
.cn-placeholder svg { width:26px; height:26px; flex:none; }
.cn-placeholder span { display:-webkit-box; -webkit-line-clamp:4; -webkit-box-orient:vertical; overflow:hidden; color:var(--text-secondary); }

.cn-grid { display:grid; grid-template-columns:repeat(auto-fill, minmax(142px, 1fr)); gap:18px 12px; }
.cn-grid-rest { grid-column:1 / -1; }
.cn-grid .cn-card { width:auto; }
.cn-more { display:flex; justify-content:center; }
.cn-muted { margin:0; color:var(--text-tertiary); font-size:var(--small-font-size); }
.cn-attribution { margin:10px 0 0; color:var(--text-tertiary); font-size:var(--smaller-font-size); }

.cn-chips { display:flex; flex-wrap:wrap; gap:6px; }
.cn-chip { height:26px; padding:0 11px; border:1px solid var(--border-light); border-radius:999px; background:transparent; color:var(--text-secondary); font:inherit; font-size:var(--small-font-size); cursor:pointer; }
.cn-chip:hover { background:var(--hover-bg); color:var(--title-color); }

.cn-empty { display:flex; flex-direction:column; align-items:center; gap:10px; max-width:440px; margin:8vh auto 0; text-align:center; }
.cn-empty h2 { margin:0; color:var(--title-color); font-size:17px; font-weight:650; }
.cn-empty p { margin:0; color:var(--text-secondary); line-height:1.5; }
.cn-empty-icon { width:40px; height:40px; color:var(--text-tertiary); }
.cn-actions { display:flex; gap:8px; }
.cn-empty-actions { display:flex; flex-wrap:wrap; justify-content:center; gap:8px; margin-top:6px; }

/* ---- Title page ---- */
.cn-section { display:flex; flex-direction:column; gap:10px; min-width:0; }
.cn-section-head { display:flex; align-items:center; justify-content:space-between; gap:12px; flex-wrap:wrap; }
.cn-season-picker { width:220px; max-width:100%; }
.cn-season-picker .select-field { min-width:0; width:100%; }
.cn-facts { display:grid; grid-template-columns:repeat(auto-fill, minmax(200px, 1fr)); gap:10px 24px; margin:0; }
.cn-fact { min-width:0; }
.cn-fact dt { color:var(--text-tertiary); font-size:var(--smaller-font-size); }
.cn-fact dd { margin:2px 0 0; color:var(--text-color); font-size:var(--small-font-size); }
.cn-link { display:inline-flex; align-items:center; gap:5px; padding:2px 4px; border:none; border-radius:var(--radius-sm); background:none; color:var(--text-secondary); font:inherit; font-size:var(--small-font-size); cursor:pointer; }
.cn-link:hover { background:var(--hover-bg); color:var(--title-color); }
.cn-link svg { width:13px; height:13px; }

.cn-episodes { display:flex; flex-direction:column; gap:1px; }
.cn-episode { display:flex; gap:14px; align-items:flex-start; padding:8px; border:none; border-radius:6px; background:none; color:inherit; font:inherit; text-align:left; cursor:pointer; outline:none; }
.cn-episode:hover { background:var(--hover-bg); }
.cn-episode:focus-visible { box-shadow:inset 0 0 0 var(--focus-ring-width, 2px) var(--focus-ring-color, var(--accent-color)); }
.cn-episode.current, .cn-episode.current:hover { background:var(--accent-tint-bg); }
.cn-episode-art { position:relative; display:grid; place-items:center; flex:none; width:168px; aspect-ratio:16 / 9; overflow:hidden; border-radius:4px; background:var(--container-color-light); }
.cn-episode-art img { width:100%; height:100%; object-fit:cover; }
.cn-episode-number { color:var(--text-tertiary); font-size:18px; font-weight:600; }
.cn-episode-play { position:absolute; display:grid; place-items:center; width:34px; height:34px; padding:0; border:none; border-radius:50%; background:color-mix(in srgb, var(--surface-color-alt) 80%, transparent); color:var(--title-color); cursor:pointer; opacity:.85; transition:opacity .15s, transform .15s; }
.cn-episode-play:hover { opacity:1; transform:scale(1.08); }
.cn-episode-play svg { width:15px; height:15px; margin-left:2px; }
.cn-episode-body { display:flex; flex-direction:column; gap:4px; min-width:0; padding-top:2px; }
.cn-episode-head { display:flex; flex-wrap:wrap; align-items:center; gap:4px 10px; }
.cn-episode-title { color:var(--title-color); font-size:var(--small-font-size); font-weight:600; }
.cn-episode-meta { color:var(--text-tertiary); font-size:var(--smaller-font-size); }
.cn-episode-overview { display:-webkit-box; -webkit-line-clamp:3; -webkit-box-orient:vertical; overflow:hidden; color:var(--text-secondary); font-size:var(--small-font-size); line-height:1.45; }
@container (max-width: 520px) { .cn-episode-art { width:112px; } }

.cn-files { display:flex; flex-direction:column; gap:1px; }
.cn-file { display:flex; flex-direction:column; padding:0 4px; border-radius:4px; }
.cn-file-line { display:flex; align-items:center; gap:8px; height:34px; }
.cn-file:hover, .cn-file.editing { background:var(--hover-bg); }
.cn-file-details { flex:none; max-width:45%; overflow:hidden; color:var(--text-tertiary); font-size:var(--smaller-font-size); text-overflow:ellipsis; white-space:nowrap; }
.cn-file-edit { display:flex; align-items:flex-end; gap:12px; padding:4px 4px 10px 34px; }
.cn-file-edit .cn-details-fields { flex:1; }
.cn-file-reveal.active { opacity:1; color:var(--title-color); }
.cn-details-fields { display:grid; grid-template-columns:repeat(auto-fill, minmax(170px, 1fr)); gap:8px 12px; min-width:0; }
.cn-field { display:flex; flex-direction:column; gap:4px; min-width:0; }
.cn-field-wide { grid-column:span 2; }
@container (max-width: 520px) { .cn-field-wide { grid-column:auto; } }
.cn-field-label { color:var(--text-tertiary); font-size:var(--smaller-font-size); }
.cn-modal-body { display:flex; flex-direction:column; gap:20px; }
.cn-modal-section { display:flex; flex-direction:column; gap:10px; min-width:0; }
.cn-modal-heading { margin:0; color:var(--title-color); font-size:var(--small-font-size); font-weight:600; }
.cn-modal-note { display:flex; align-items:center; gap:12px; }
.cn-modal-footer { display:flex; justify-content:flex-end; gap:8px; }
.cn-modal-hint { margin:0; font-size:var(--smaller-font-size); word-break:break-all; }
.cn-modal-error { margin:0; color:var(--text-error, var(--color-red)); font-size:var(--small-font-size); }
.cn-film-choice { display:flex; align-items:center; gap:14px; padding:10px; border:1px solid var(--border-light); border-radius:6px; }
.cn-film-choice .cn-candidate-art { width:56px; }
.cn-film-choice .cn-candidate-title { font-size:var(--font-size, 14px); }
.cn-film-choice .cn-candidate-overview { display:-webkit-box; -webkit-line-clamp:2; -webkit-box-orient:vertical; white-space:normal; line-height:1.4; }
.cn-candidate-meta, .cn-candidate-year { color:var(--text-tertiary); font-size:var(--smaller-font-size); font-weight:400; }
.cn-candidate-art { display:grid; place-items:center; color:var(--text-tertiary); }
.cn-candidate-art > svg { width:16px; height:16px; }
.cn-add-search { width:100%; }
.cn-attach-film { display:flex; flex-direction:column; gap:8px; }
.cn-attach-film.searching { height:192px; }
.cn-add-results { display:flex; flex-direction:column; gap:6px; flex:1; min-height:0; overflow-y:auto; margin:0 -6px; padding:0 6px; }
.cn-add-results .cn-field-label { padding:0 6px; }
.cn-add-empty { margin:auto 0; padding:0 6px; font-size:var(--small-font-size); text-align:center; }
.cn-candidate-skeleton { cursor:default; }
.cn-candidate-skeleton:hover { background:none; }
.cn-pick-size { flex:none; font-size:var(--smaller-font-size); }
.cn-attach-head { display:flex; align-items:center; justify-content:space-between; gap:12px; min-height:28px; }
.cn-attach-filter { width:220px; }
.cn-attach-list { display:flex; flex-direction:column; gap:2px; height:320px; overflow-y:auto; margin:0 -6px; padding:0 6px; }
.cn-attach-row { display:flex; flex-direction:column; border-radius:6px; }
.cn-attach-row.open { background:var(--accent-tint-bg); }
.cn-attach-line { display:flex; align-items:center; gap:10px; width:100%; min-width:0; height:36px; padding:0 8px; border:none; border-radius:6px; background:none; color:inherit; font:inherit; text-align:left; cursor:pointer; }
.cn-attach-line:hover { background:var(--hover-bg); }
.cn-attach-row.open .cn-attach-line:hover { background:none; }
.cn-attach-line.split { gap:0; padding:0 8px 0 0; cursor:default; }
.cn-attach-tick { display:grid; place-items:center; flex:none; width:34px; height:36px; padding:0; border:none; background:none; cursor:pointer; }
.cn-attach-tick:disabled { cursor:default; }
.cn-attach-open { display:flex; align-items:center; gap:10px; flex:1; min-width:0; height:36px; padding:0; border:none; background:none; color:inherit; font:inherit; text-align:left; cursor:pointer; }
.cn-attach-edit { display:grid; place-items:center; flex:none; color:var(--text-tertiary); }
.cn-attach-edit svg { width:14px; height:14px; }
.cn-attach-row.open .cn-attach-edit, .cn-attach-open:hover .cn-attach-edit { color:var(--accent-color); }
.cn-attach-check { display:grid; place-items:center; flex:none; width:16px; height:16px; box-sizing:border-box; border:1px solid var(--border-medium); border-radius:4px; color:var(--accent-button-text, #fff); }
.cn-attach-check svg { width:11px; height:11px; stroke-width:3; }
.cn-attach-row.checked .cn-attach-check { border-color:transparent; background:var(--accent-color); }
.cn-attach-row.locked .cn-attach-check { border-color:transparent; background:var(--container-color-light); color:var(--text-secondary); }
.cn-attach-owner { flex:none; max-width:40%; overflow:hidden; color:var(--text-secondary); font-size:var(--smaller-font-size); text-overflow:ellipsis; white-space:nowrap; }
.cn-attach-owner.none { color:var(--text-tertiary); font-style:italic; }
.cn-attach-details { padding:2px 8px 10px 34px; }
.cn-attach-foot { display:flex; align-items:center; justify-content:space-between; gap:12px; }
.cn-link-btn { display:inline-flex; flex:none; align-items:center; gap:6px; padding:2px 4px; border:none; border-radius:var(--radius-sm); background:none; color:var(--text-secondary); font:inherit; font-size:var(--smaller-font-size); cursor:pointer; }
.cn-link-btn:hover { background:var(--hover-bg); color:var(--title-color); }
.cn-link-btn svg { width:13px; height:13px; }
.cn-file-play, .cn-file-reveal { display:grid; place-items:center; width:26px; height:26px; flex:none; padding:0; border:none; border-radius:var(--radius-sm); background:none; color:var(--text-secondary); cursor:pointer; }
.cn-file-play:hover, .cn-file-reveal:hover { background:var(--hover-bg); color:var(--title-color); }
.cn-file-play svg { width:13px; height:13px; }
.cn-file-reveal svg { width:14px; height:14px; }
.cn-file-name { flex:1; min-width:0; overflow:hidden; color:var(--text-color); font-size:var(--small-font-size); text-overflow:ellipsis; white-space:nowrap; }
.cn-file-reveal { opacity:0; }
.cn-file:hover .cn-file-reveal, .cn-file-reveal:focus-visible { opacity:1; }

.cn-person { display:flex; flex-direction:column; align-items:center; gap:2px; flex:none; width:104px; padding:0; border:none; background:none; color:inherit; font:inherit; text-align:center; cursor:pointer; }
.cn-person:hover .cn-person-name { color:var(--title-color); text-decoration:underline; }
.cn-person:hover .cn-person-art img { transform:scale(1.05); }
.cn-person-art img { transition:transform .2s ease; }
.cn-person-art { display:grid; place-items:center; width:84px; height:84px; margin-bottom:4px; overflow:hidden; border-radius:50%; background:var(--container-color-light); color:var(--text-tertiary); font-size:24px; font-weight:600; }
.cn-person-art img { width:100%; height:100%; object-fit:cover; }
.cn-person-name { max-width:100%; overflow:hidden; color:var(--text-color); font-size:var(--small-font-size); font-weight:550; text-overflow:ellipsis; white-space:nowrap; }
.cn-person-role { max-width:100%; overflow:hidden; color:var(--text-tertiary); font-size:var(--smaller-font-size); text-overflow:ellipsis; white-space:nowrap; }

/* ---- Identify ---- */
.cn-identify-search { display:flex; gap:8px; align-items:center; max-width:560px; }
.cn-identify-search .search-field { flex:1; min-width:0; }
.cn-candidates { display:flex; flex-direction:column; gap:1px; max-width:760px; }
.cn-candidate { display:flex; align-items:center; gap:12px; padding:6px; border:none; border-radius:6px; background:none; color:inherit; font:inherit; text-align:left; cursor:pointer; }
.cn-candidate:hover { background:var(--hover-bg); }
.cn-candidate.chosen { background:var(--accent-tint-bg); }
.cn-candidate-art { flex:none; width:42px; aspect-ratio:2 / 3; overflow:hidden; border-radius:4px; background:var(--container-color-light); }
.cn-candidate-art img { width:100%; height:100%; object-fit:cover; }
.cn-candidate-body { display:flex; flex-direction:column; gap:2px; flex:1; min-width:0; }
.cn-candidate-title { color:var(--title-color); font-size:var(--small-font-size); font-weight:600; }
.cn-candidate-overview { overflow:hidden; color:var(--text-tertiary); font-size:var(--smaller-font-size); text-overflow:ellipsis; white-space:nowrap; }
.cn-candidate-check { flex:none; color:var(--title-color); }
.cn-candidate-check svg { width:15px; height:15px; }

/* ---- Settings ---- */
.cn-settings-key { display:flex; gap:8px; align-items:center; margin:0 0 6px; }
.cn-settings-input { min-width:0; height:28px; box-sizing:border-box; padding:0 8px; border:1px solid var(--border-medium); border-radius:var(--radius-sm);
  background:var(--input-bg, transparent); color:var(--text-color); font:inherit; font-size:var(--small-font-size); outline:none; }
.cn-settings-input:focus { border-color:var(--accent-color); }
.cn-settings-key .cn-settings-input { flex:1; }
.cn-settings-key-saved { display:flex; flex:1; min-width:0; height:28px; box-sizing:border-box; align-items:center; gap:7px; padding:0 8px; border:1px solid var(--border-subtle, var(--border-medium)); border-radius:var(--radius-sm); color:var(--text-color); font-size:var(--small-font-size); }
.cn-settings-key-saved svg { flex:none; width:14px; height:14px; color:var(--tint-green-text); }
.cn-settings-key-dots { overflow:hidden; color:var(--text-tertiary); letter-spacing:1px; white-space:nowrap; }
.cn-settings-region { width:240px; }
.cn-settings-folder { width:260px; }
.cn-settings-button { flex:none; height:28px; padding:0 12px; border:1px solid var(--border-medium); border-radius:var(--radius-sm); background:transparent; color:var(--text-color); font:inherit; font-size:var(--small-font-size); cursor:pointer; }
.cn-settings-button:hover { background:var(--hover-bg); }
.cn-settings-button.primary { border-color:transparent; background:var(--accent-color); color:var(--accent-button-text, #fff); }
.cn-settings-button:disabled { opacity:.55; cursor:default; }
.cn-settings-message { margin:0 0 8px; color:var(--text-secondary); font-size:var(--small-font-size); }
.cn-settings-ok, .cn-settings-count { color:var(--tint-green-text); }
.cn-settings-muted { color:var(--text-tertiary); }
.cn-settings-attribution, .cn-settings-hint { margin:8px 0 0; color:var(--text-tertiary); font-size:var(--smaller-font-size); line-height:1.45; }

/* ---- Person, episode, trailer ---- */
.cn-name-link { padding:0; border:none; background:none; color:inherit; font:inherit; cursor:pointer; }
.cn-name-link:hover { color:var(--title-color); text-decoration:underline; }
.cn-count { color:var(--text-tertiary); font-weight:400; font-variant-numeric:tabular-nums; }
.cn-person-header-body { display:flex; gap:28px; align-items:flex-start; padding:28px 28px 8px; }
.cn-person-portrait { display:grid; place-items:center; flex:none; width:clamp(130px, 17cqi, 200px); aspect-ratio:2 / 3; overflow:hidden; border-radius:8px; background:var(--container-color-light); color:var(--text-tertiary); font-size:48px; font-weight:600; box-shadow:0 0 0 1px color-mix(in srgb, var(--border-light) 60%, transparent); }
.cn-person-portrait img { width:100%; height:100%; object-fit:cover; }
.cn-person-intro { display:flex; flex-direction:column; gap:10px; min-width:0; max-width:760px; padding-top:4px; }
.cn-bio { display:flex; flex-direction:column; align-items:flex-start; gap:4px; }
.cn-bio-text { margin:0; color:var(--text-color); line-height:1.6; white-space:pre-line; }
.cn-bio-text.folded { display:-webkit-box; -webkit-line-clamp:6; -webkit-box-orient:vertical; overflow:hidden; }
@container (max-width: 560px) { .cn-person-header-body { flex-direction:column; } .cn-person-portrait { width:120px; } }
.cn-episode-nav { display:flex; justify-content:space-between; gap:12px; }
.cn-episode-nav .cn-link { max-width:48%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cn-episode-nav .cn-link:disabled { opacity:.45; cursor:default; background:none; }
.cn-still { display:block; flex:none; width:300px; aspect-ratio:16 / 9; overflow:hidden; border-radius:6px; background:var(--container-color-light); }
.cn-still img { width:100%; height:100%; object-fit:cover; }
.cn-trailer { position:absolute; inset:0; z-index:20; display:grid; place-items:center; padding:24px; background:color-mix(in srgb, var(--surface-color-alt) 72%, transparent); backdrop-filter:blur(2px); }
.cn-trailer-box { display:flex; flex-direction:column; width:min(1100px, 100%); max-height:100%; overflow:hidden; border:1px solid var(--border-light); border-radius:8px; background:#000; }
.cn-trailer-bar { display:flex; align-items:center; gap:6px; height:36px; padding:0 6px 0 12px; background:var(--surface-color-alt); }
.cn-trailer-title { flex:1; min-width:0; overflow:hidden; color:var(--title-color); font-size:var(--small-font-size); font-weight:600; text-overflow:ellipsis; white-space:nowrap; }
.cn-trailer-btn { display:grid; place-items:center; width:26px; height:26px; padding:0; border:none; border-radius:var(--radius-sm); background:none; color:var(--text-secondary); cursor:pointer; }
.cn-trailer-btn:hover { background:var(--hover-bg); color:var(--title-color); }
.cn-trailer-btn svg { width:14px; height:14px; }
.cn-trailer-video { position:relative; width:100%; aspect-ratio:16 / 9; max-height:calc(100vh - 140px); }
.cn-trailer-video > * { position:absolute; inset:0; width:100%; height:100%; }

/* ---- Properties (right sidebar) ---- */
.cn-props-frame { display:flex; flex-direction:column; flex:1; height:100%; min-height:0; min-width:0; font-family:var(--interface-font); color:var(--text-color); }
.cn-props { display:flex; flex-direction:column; gap:10px; padding-bottom:16px; }
.cn-props-heading { display:flex; align-items:center; gap:6px; margin:6px 0 0; color:var(--title-color); font-size:var(--small-font-size); font-weight:650; }
.cn-props-count { color:var(--text-tertiary); font-weight:400; font-variant-numeric:tabular-nums; }
.cn-props-note { margin:0; color:var(--text-tertiary); font-size:var(--smaller-font-size); line-height:1.45; }
.cn-props-section { display:flex; flex-direction:column; gap:6px; }
.cn-props > :not(.props-info-table):not(.cn-props-section), .cn-props-section > :not(.props-info-table) { margin-inline:12px; }
.cn-props-header { display:flex; gap:12px; align-items:flex-start; }
.cn-props-poster { flex:none; width:78px; aspect-ratio:2 / 3; overflow:hidden; border-radius:6px; background:var(--container-color-light); }
.cn-props-poster img { width:100%; height:100%; object-fit:cover; }
.cn-props-title { display:flex; flex-direction:column; gap:4px; min-width:0; padding-top:2px; }
.cn-props-title strong { color:var(--title-color); font-size:14px; font-weight:650; line-height:1.25; }
.cn-props-title em { color:var(--text-secondary); font-size:var(--smaller-font-size); line-height:1.35; }
.cn-props-rating { display:inline-flex; align-items:center; gap:4px; color:var(--text-color); font-size:var(--small-font-size); font-weight:600; font-variant-numeric:tabular-nums; }
.cn-props-rating svg { width:12px; height:12px; color:var(--tint-yellow-text, #c99a2e); }
.cn-props-rating span { color:var(--text-tertiary); font-weight:400; font-size:var(--smaller-font-size); }
.cn-props-path { overflow-wrap:anywhere; }
.cn-props-links { display:flex; flex-wrap:wrap; gap:4px; }
.cn-props-link, .cn-props-more { display:inline-flex; align-items:center; gap:5px; height:24px; padding:0 8px; border:1px solid var(--border-light); border-radius:var(--radius-sm);
  background:transparent; color:var(--text-secondary); font:inherit; font-size:var(--smaller-font-size); cursor:pointer; }
.cn-props-link:hover, .cn-props-more:hover { background:var(--hover-bg); color:var(--title-color); }
.cn-props-link svg { width:11px; height:11px; }
.cn-props-more { align-self:flex-start; }
.cn-props-chips { display:flex; flex-wrap:wrap; gap:4px; }
.cn-props-chip { padding:1px 8px; border-radius:999px; background:var(--container-color-light); color:var(--text-secondary); font-size:var(--smaller-font-size); line-height:18px; }
.cn-provider-group { display:flex; flex-direction:column; gap:4px; }
.cn-provider-kind { color:var(--text-tertiary); font-size:var(--smaller-font-size); }
.cn-providers { display:flex; flex-wrap:wrap; gap:6px; }
.cn-provider { display:flex; flex-direction:column; align-items:center; gap:3px; width:52px; }
.cn-provider img, .cn-provider-fallback { display:grid; place-items:center; width:36px; height:36px; border-radius:8px; object-fit:cover; background:var(--container-color-light); color:var(--text-secondary); font-size:11px; font-weight:600; }
.cn-provider-name { max-width:100%; overflow:hidden; color:var(--text-tertiary); font-size:10px; text-align:center; text-overflow:ellipsis; white-space:nowrap; }
.cn-props-files { display:flex; flex-direction:column; gap:1px; }
.cn-props-file { display:flex; align-items:center; gap:7px; height:26px; padding:0 6px; border:none; border-radius:var(--radius-sm); background:none; color:var(--text-color); font:inherit; font-size:var(--smaller-font-size); text-align:left; cursor:pointer; }
.cn-props-file:hover { background:var(--hover-bg); }
.cn-props-file svg { width:10px; height:10px; flex:none; color:var(--text-tertiary); }
.cn-props-file span { min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.cn-props-person { display:flex; align-items:center; gap:10px; min-height:40px; padding:2px 6px; border:none; border-radius:var(--radius-sm); background:none; color:inherit; font:inherit; text-align:left; cursor:pointer; }
.cn-props-person:hover { background:var(--hover-bg); }
.cn-props-thumb { flex:none; width:26px; aspect-ratio:2 / 3; overflow:hidden; border-radius:3px; background:var(--container-color-light); }
.cn-props-thumb img { width:100%; height:100%; object-fit:cover; }
.cn-props-trailer { align-self:flex-start; }
.cn-props-portrait { display:grid; place-items:center; flex:none; width:34px; height:34px; overflow:hidden; border-radius:50%; background:var(--container-color-light); color:var(--text-tertiary); font-size:13px; font-weight:600; }
.cn-props-portrait img { width:100%; height:100%; object-fit:cover; }
.cn-props-person-text { display:flex; flex-direction:column; min-width:0; }
.cn-props-person-name { overflow:hidden; color:var(--text-color); font-size:var(--small-font-size); text-overflow:ellipsis; white-space:nowrap; }
.cn-props-person-role { overflow:hidden; color:var(--text-tertiary); font-size:var(--smaller-font-size); text-overflow:ellipsis; white-space:nowrap; }
.cn-review { display:flex; flex-direction:column; gap:6px; padding:10px; border:1px solid var(--border-light); border-radius:6px; }
.cn-review-head { display:flex; align-items:center; gap:8px; }
.cn-review-avatar { display:grid; place-items:center; flex:none; width:26px; height:26px; border-radius:50%; background:var(--accent-tint-bg); color:var(--title-color); font-size:12px; font-weight:650; }
.cn-review-who { display:flex; flex-direction:column; flex:1; min-width:0; }
.cn-review-author { overflow:hidden; color:var(--title-color); font-size:var(--small-font-size); font-weight:600; text-overflow:ellipsis; white-space:nowrap; }
.cn-review-date { color:var(--text-tertiary); font-size:var(--smaller-font-size); }
.cn-review-rating { display:inline-flex; align-items:center; gap:3px; flex:none; color:var(--text-color); font-size:var(--small-font-size); font-weight:600; font-variant-numeric:tabular-nums; }
.cn-review-rating svg { width:11px; height:11px; color:var(--tint-yellow-text, #c99a2e); }
.cn-review-rating span { color:var(--text-tertiary); font-weight:400; }
.cn-review-text { margin:0; color:var(--text-secondary); font-size:var(--small-font-size); line-height:1.5; white-space:pre-line; overflow-wrap:anywhere; }
.cn-review-text.folded { display:-webkit-box; -webkit-line-clamp:8; -webkit-box-orient:vertical; overflow:hidden; }
.cn-review-actions { display:flex; gap:6px; }

@media (prefers-reduced-motion: reduce) { .cn-art, .cn-shelf-arrow, .cn-shelf-title.link svg, .cn-episode-play { transition:none; } .cn-card-loading .cn-card-art, .cn-pending, .cn-skel, .cn-art, .cn-hero-art, .cn-person-art img, .cn-episode-art img, .cn-still img { animation:none; } }
/* ---- cinema code block (in notes) ---- */
.cn-fence { margin:0.75em 0; font-family:var(--interface-font); color:var(--text-color); }
.cn-fence-block { display:flex; flex-direction:column; gap:8px; container-type:inline-size; }
.cn-fence-block.inline { display:block; }
.cn-fence-block .cn-attribution { margin:0; }
.cn-fence-note { display:flex; align-items:center; justify-content:space-between; gap:10px; padding:10px 12px; border:1px solid var(--border-light); border-radius:6px; color:var(--text-secondary); font-size:var(--small-font-size); }
.cn-fence-loading { height:120px; border:1px solid var(--border-light); border-radius:6px; background:var(--container-color); }
.cn-fence-card { display:flex; gap:14px; padding:12px; border:1px solid var(--border-light); border-radius:6px; background:var(--container-color); min-width:0; }
.cn-fence-poster, .cn-fence-still, .cn-fence-avatar, .cn-fence-portrait { flex:none; padding:0; border:none; background:var(--container-color-light); color:var(--text-tertiary); cursor:pointer; overflow:hidden; }
.cn-fence-poster { width:112px; aspect-ratio:2/3; align-self:flex-start; border-radius:6px; }
.cn-fence-still { width:220px; aspect-ratio:16/9; align-self:flex-start; border-radius:6px; }
.cn-fence-avatar { width:112px; aspect-ratio:2/3; border-radius:6px; align-self:flex-start; }
.cn-fence-poster img, .cn-fence-still img, .cn-fence-avatar img { display:block; width:100%; height:100%; object-fit:cover; }
.cn-fence-avatar svg, .cn-fence-poster-empty svg { width:26px; height:26px; }
.cn-fence-poster-empty { display:grid; place-items:center; width:100%; height:100%; }
.cn-fence-avatar { display:grid; place-items:center; }
.cn-fence-body { flex:1; min-width:0; display:flex; flex-direction:column; align-items:flex-start; gap:6px; }
.cn-fence-title, .cn-fence-show, .cn-fence-link { padding:0; border:none; background:none; font:inherit; text-align:left; cursor:pointer; }
.cn-fence-title { color:var(--title-color); font-size:1.15em; font-weight:600; line-height:1.25; }
.cn-fence-show { color:var(--text-secondary); font-size:var(--small-font-size); }
.cn-fence-title:hover, .cn-fence-show:hover, .cn-fence-link:hover { text-decoration:underline; }
.cn-fence-link { color:var(--text-color); }
.cn-fence-facts { display:flex; flex-wrap:wrap; align-items:center; gap:4px 10px; color:var(--text-secondary); font-size:var(--small-font-size); }
.cn-fence-kind { display:inline-flex; align-items:center; gap:4px; }
.cn-fence-kind svg { width:12px; height:12px; }
.cn-fence-tagline { margin:0; color:var(--text-secondary); font-style:italic; font-size:var(--small-font-size); }
.cn-fence-overview { margin:0; display:-webkit-box; -webkit-line-clamp:4; -webkit-box-orient:vertical; overflow:hidden; color:var(--text-color); font-size:var(--small-font-size); line-height:1.5; }
.cn-fence-line { display:flex; gap:8px; font-size:var(--small-font-size); line-height:1.45; max-width:100%; }
.cn-fence-label { flex:none; min-width:84px; color:var(--text-tertiary); }
.cn-fence-value { min-width:0; color:var(--text-color); }
.cn-fence-where { display:flex; flex-direction:column; gap:4px; }
.cn-fence-credit { color:var(--text-tertiary); font-size:var(--smaller-font-size); }
.cn-fence-actions { display:flex; flex-wrap:wrap; gap:6px; margin-top:4px; }
.cn-fence-actions .cn-button { height:28px; padding:0 10px; background:var(--container-color-light); }
.cn-fence-actions .cn-button.primary { background:var(--accent-color); }
.cn-fence-chip { display:inline-flex; align-items:center; gap:6px; max-width:100%; height:26px; padding:0 10px 0 3px; border:1px solid var(--border-light); border-radius:6px; background:var(--container-color);
  color:var(--text-color); font:inherit; font-size:var(--small-font-size); cursor:pointer; vertical-align:middle; }
.cn-fence-chip:hover { background:var(--hover-bg); }
.cn-fence-chip-art { display:grid; place-items:center; flex:none; width:16px; height:20px; overflow:hidden; border-radius:2px; color:var(--text-tertiary); }
.cn-fence-chip-art.round { width:20px; border-radius:50%; }
.cn-fence-chip-art img { width:100%; height:100%; object-fit:cover; }
.cn-fence-chip-art svg { width:13px; height:13px; }
.cn-fence-chip-label { flex:0 1 auto; min-width:0; overflow:hidden; color:var(--title-color); font-weight:500; text-overflow:ellipsis; white-space:nowrap; }
.cn-fence-chip-sub { flex:none; color:var(--text-tertiary); }
.cn-fence-many { display:flex; flex-direction:column; gap:8px; }
.cn-fence-many.poster, .cn-fence-person-posters { display:grid; grid-template-columns:repeat(auto-fill, minmax(118px, 1fr)); gap:14px 12px; }
.cn-fence-many.inline { flex-direction:row; flex-wrap:wrap; gap:6px; }
.cn-fence-many .cn-card, .cn-fence-person-posters .cn-card { width:auto; }
.cn-fence-portrait { display:flex; flex-direction:column; gap:6px; background:none; text-align:left; font:inherit; color:var(--title-color); font-size:var(--small-font-size); font-weight:600; }
.cn-fence-portrait img, .cn-fence-portrait > svg { width:100%; aspect-ratio:2/3; object-fit:cover; border-radius:6px; background:var(--container-color-light); }
.cn-fence-portrait > svg { padding:30%; box-sizing:border-box; }
@container (max-width: 420px) {
  .cn-fence-card { flex-direction:column; }
  .cn-fence-poster, .cn-fence-avatar { width:96px; }
  .cn-fence-still { width:100%; }
}
`

const STYLE_ID = 'cinema-styles'

/** Inject (or refresh, on hot reload) the plugin stylesheet. */
export function injectStyles(): () => void {
  let element = document.getElementById(STYLE_ID) as HTMLStyleElement | null
  if (!element) {
    element = document.createElement('style')
    element.id = STYLE_ID
    document.head.appendChild(element)
  }
  element.textContent = CSS
  const owned = element
  return () => { if (document.getElementById(STYLE_ID) === owned) owned.remove() }
}
