/* amigo-theme.js - opt-in Light / Arcade theme + Calm Mode for Amigo pages. PILOT, 9 Dec 2026.
   Safe by design (see ../theme-spec-review.md):
   - Does nothing to a page that doesn't load it. Colours live in --amigo-* variables and the
     page maps its OWN variables onto them, so nothing an app already calls --bg or data-theme is touched.
   - Mounts its two buttons only into <div data-amigo-controls>; never a floating pill over a game.
   - Calm Mode is opt-in (never switched on for you) and cuts decoration only: transitions,
     shadows, and anything a page marks .amigo-decor. Gameplay animations keep running.
     Canvas games can read window.AMIGO_CALM or listen for "amigo:themechange".
   - Recolours pad.js's own focus ring (.amigo-pad-focus) without editing pad.js: yellow on dark,
     cobalt on light (yellow on a light page is about 1.6:1 and hard to see).
   Use: <script src="amigo-theme.js" data-default="arcade|light"></script>              */
(function () {
  "use strict";
  var root = document.documentElement;
  var me = document.currentScript;
  var KEY_THEME = "amigo_theme", KEY_CALM = "amigo_calm";
  var CSS = [
    'html[data-amigo-theme=light]{--amigo-canvas:#F8FAFC;--amigo-surface:#FFFFFF;--amigo-subtle:#F1F5F9;--amigo-border:#CBD5E1;',
    '--amigo-ink:#0F172A;--amigo-muted:#475569;--amigo-primary:#2563EB;--amigo-primary-ink:#FFFFFF;--amigo-pop:#B45309;',
    '--amigo-success:#047857;--amigo-nudge:#B45309;--amigo-danger:#DC2626;--amigo-focus-ring:#2563EB;--amigo-focus-halo:#FFFFFF;',
    '--amigo-shadow:0 4px 0 rgba(15,23,42,.12);color-scheme:light}',
    'html[data-amigo-theme=arcade]{--amigo-canvas:#0F172A;--amigo-surface:#1E293B;--amigo-subtle:#0B1120;--amigo-border:#334155;',
    '--amigo-ink:#F1F5F9;--amigo-muted:#94A3B8;--amigo-primary:#38BDF8;--amigo-primary-ink:#0F172A;--amigo-pop:#FACC15;',
    '--amigo-success:#34D399;--amigo-nudge:#FB923C;--amigo-danger:#FB7185;--amigo-focus-ring:#FACC15;--amigo-focus-halo:#0F172A;',
    '--amigo-shadow:0 4px 0 rgba(2,6,23,.55);color-scheme:dark}',
    'html[data-amigo-calm=true]{--amigo-pop:var(--amigo-muted);--amigo-shadow:none}',
    'html[data-amigo-calm=true] *,html[data-amigo-calm=true] *::before,html[data-amigo-calm=true] *::after{transition:none!important}',
    'html[data-amigo-calm=true] .amigo-decor{animation:none!important}',
    /* outline only: no position / z-index, so absolutely placed game buttons never move */
    'html[data-amigo-theme] :focus-visible{outline:3px solid var(--amigo-focus-ring);outline-offset:3px}',
    /* pad.js menu mode rings (same selectors pad.js uses), recoloured per theme */
    'html[data-amigo-theme] a:focus-visible,html[data-amigo-theme] button:focus-visible,html[data-amigo-theme] .card:focus{outline:5px solid var(--amigo-focus-ring);outline-offset:4px;box-shadow:0 0 0 9px var(--amigo-focus-halo)}',
    'html[data-amigo-theme] .amigo-pad-focus{outline:4px solid var(--amigo-focus-ring)!important;outline-offset:3px!important;box-shadow:0 0 0 8px var(--amigo-focus-halo)!important}',
    '.amigo-theme-bar{display:inline-flex;gap:12px;padding:4px;background:var(--amigo-surface);border:2px solid var(--amigo-border);border-radius:999px}',
    '.amigo-theme-bar button{display:inline-flex;align-items:center;gap:6px;min-height:44px;min-width:44px;padding:0 14px;border:2px solid transparent;',
    'border-radius:999px;background:transparent;color:var(--amigo-ink);font:700 15px/1 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;cursor:pointer}',
    '.amigo-theme-bar button[aria-pressed=true]{background:var(--amigo-primary);color:var(--amigo-primary-ink);border-color:var(--amigo-ink)}',
    '.amigo-num{font-family:ui-monospace,"Cascadia Mono","SF Mono",Consolas,monospace;font-variant-numeric:tabular-nums}',
    '@media print{html[data-amigo-theme]{--amigo-canvas:#fff;--amigo-surface:#fff;--amigo-subtle:#fff;--amigo-ink:#000;--amigo-muted:#334155;',
    '--amigo-border:#334155;--amigo-shadow:none;color-scheme:light}.amigo-theme-bar,.no-print{display:none!important}.amigo-card{break-inside:avoid}}'
  ].join("");

  function get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function put(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  var fallback = (me && me.getAttribute("data-default")) === "light" ? "light" : "arcade";
  var state = {
    theme: get(KEY_THEME) === "light" || get(KEY_THEME) === "arcade" ? get(KEY_THEME) : fallback,
    calm: get(KEY_CALM) === "true"
  };

  var st = document.createElement("style"); st.id = "amigo-theme-css"; st.textContent = CSS;
  (document.head || root).appendChild(st);

  function apply(save) {
    root.setAttribute("data-amigo-theme", state.theme);
    root.setAttribute("data-amigo-calm", String(state.calm));
    window.AMIGO_CALM = state.calm;
    if (save) { put(KEY_THEME, state.theme); put(KEY_CALM, String(state.calm)); }
    var bar = document.querySelector(".amigo-theme-bar");
    if (bar) {
      var t = bar.children[0], c = bar.children[1];
      t.textContent = state.theme === "arcade" ? "☀️ Light" : "🌙 Arcade";
      t.setAttribute("aria-label", state.theme === "arcade" ? "Switch to light colours" : "Switch to arcade (dark) colours");
      c.textContent = state.calm ? "🍃 Calm on" : "🍃 Calm";
      c.setAttribute("aria-pressed", String(state.calm));
    }
    try { window.dispatchEvent(new CustomEvent("amigo:themechange", { detail: { theme: state.theme, calm: state.calm } })); } catch (e) {}
  }

  function mount() {
    var host = document.querySelector("[data-amigo-controls]");
    if (!host || host.querySelector(".amigo-theme-bar")) return;
    var bar = document.createElement("div");
    bar.className = "amigo-theme-bar no-print"; bar.setAttribute("role", "group"); bar.setAttribute("aria-label", "Colours and Calm Mode");
    var t = document.createElement("button"), c = document.createElement("button");
    t.type = c.type = "button";
    t.onclick = function () { state.theme = state.theme === "arcade" ? "light" : "arcade"; apply(true); };
    c.onclick = function () { state.calm = !state.calm; apply(true); };
    bar.appendChild(t); bar.appendChild(c); host.appendChild(bar);
    apply(false);
  }

  window.addEventListener("storage", function (e) {
    if (e.key === KEY_THEME && (e.newValue === "light" || e.newValue === "arcade")) { state.theme = e.newValue; apply(false); }
    if (e.key === KEY_CALM && e.newValue) { state.calm = e.newValue === "true"; apply(false); }
  });

  apply(false);
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();

  window.AmigoTheme = {
    get: function () { return { theme: state.theme, calm: state.calm }; },
    setTheme: function (v) { state.theme = v === "light" ? "light" : "arcade"; apply(true); },
    setCalm: function (v) { state.calm = !!v; apply(true); }
  };
})();
