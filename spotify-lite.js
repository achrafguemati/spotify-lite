/* Spotify Lite v1.0.1
 * A lighter Spotify: no animations, no video canvases, no heavy shelves.
 * https://github.com/achrafguemati/spotify-lite
 */
(function SpotifyLite() {
  "use strict";

  if (window.__spotifyLiteLoaded) return;
  window.__spotifyLiteLoaded = true;

  const VERSION = "1.0.1";
  const STORE_KEY = "spotify-lite:settings:v1";
  const ROOT = document.documentElement;
  const STYLE_ID = "spotify-lite-style";

  const DEFAULTS = {
    enabled: true,
    animations: true,
    media: true,
    shelves: true,
    flat: true,
  };

  // Home shelves that cost space and bandwidth without being music.
  const SHELF_BLOCK = /\b(podcasts?|audiobooks?|episodes?|shows?|videos?|documentar(?:y|ies)|live events?|merch)\b/i;

  let settings = { ...DEFAULTS };
  let observer = null;
  let sweepTimer = null;
  let sweepQueued = false;
  let topbar = null;
  let menuItems = {};
  let menuRegistered = false;

  function loadSettings() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return;
      for (const key of Object.keys(DEFAULTS)) {
        if (typeof parsed[key] === "boolean") settings[key] = parsed[key];
      }
    } catch {}
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORE_KEY, JSON.stringify(settings));
    } catch {}
  }

  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      html.sl-on.sl-anim *,
      html.sl-on.sl-anim *::before,
      html.sl-on.sl-anim *::after {
        animation-duration: 0.001ms !important;
        animation-delay: 0s !important;
        animation-iteration-count: 1 !important;
        transition-duration: 0.001ms !important;
        transition-delay: 0s !important;
        scroll-behavior: auto !important;
      }

      html.sl-on.sl-media video,
      html.sl-on.sl-media canvas,
      html.sl-on.sl-media .main-trackCanvas,
      html.sl-on.sl-media [data-testid="canvas"],
      html.sl-on.sl-media [data-testid="video-canvas"] {
        display: none !important;
      }

      html.sl-on.sl-flat *,
      html.sl-on.sl-flat *::before,
      html.sl-on.sl-flat *::after {
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
      }

      html.sl-on.sl-flat .main-card-card,
      html.sl-on.sl-flat .main-cardImage-imageWrapper,
      html.sl-on.sl-flat .main-entityHeader-image,
      html.sl-on.sl-flat .main-trackList-trackListRow {
        box-shadow: none !important;
      }

      html.sl-on.sl-flat .main-home-homeHeader {
        background-image: none !important;
      }

      [data-sl-hidden="1"] {
        display: none !important;
      }

      .sl-settings {
        display: flex;
        flex-direction: column;
        gap: 14px;
        padding: 6px 2px 2px;
        min-width: 280px;
      }
      .sl-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 18px;
      }
      .sl-row-label {
        display: flex;
        flex-direction: column;
        gap: 2px;
      }
      .sl-row-title {
        font-size: 14px;
        font-weight: 600;
      }
      .sl-row-hint {
        font-size: 12px;
        opacity: 0.62;
      }
      .sl-footer {
        font-size: 11px;
        opacity: 0.5;
        padding-top: 4px;
      }
      .sl-toggle {
        position: relative;
        width: 38px;
        height: 22px;
        flex: 0 0 38px;
        border-radius: 11px;
        background: rgba(255, 255, 255, 0.18);
        cursor: pointer;
        transition: background 0.15s ease;
      }
      .sl-toggle::after {
        content: "";
        position: absolute;
        top: 3px;
        left: 3px;
        width: 16px;
        height: 16px;
        border-radius: 50%;
        background: #fff;
        transition: transform 0.15s ease;
      }
      .sl-toggle[aria-checked="true"] {
        background: #1ed760;
      }
      .sl-toggle[aria-checked="true"]::after {
        transform: translateX(16px);
        background: #000;
      }
      .sl-toggle:focus-visible {
        outline: 2px solid #1ed760;
        outline-offset: 2px;
      }
    `;
    document.head.appendChild(style);
  }

  function shelfTitle(el) {
    const node = el.querySelector("h2, h3, h4, .main-shelf-title, [data-testid='shelf-title']");
    return (node?.textContent || "").trim();
  }

  function hideShelves() {
    let hidden = 0;
    for (const el of document.querySelectorAll('[data-testid="component-shelf"]')) {
      const title = shelfTitle(el);
      if (!title) continue;
      if (SHELF_BLOCK.test(title)) {
        el.setAttribute("data-sl-hidden", "1");
        hidden++;
      } else if (el.getAttribute("data-sl-hidden") === "1") {
        el.removeAttribute("data-sl-hidden");
      }
    }
    return hidden;
  }

  function killMedia() {
    let killed = 0;
    for (const video of document.querySelectorAll("video")) {
      if (video.dataset.slKilled === "1") continue;
      video.dataset.slKilled = "1";
      try {
        video.pause();
        video.removeAttribute("src");
        video.load();
      } catch {}
      video.style.display = "none";
      killed++;
    }
    for (const canvas of document.querySelectorAll("canvas")) {
      if (canvas.dataset.slKilled === "1") continue;
      canvas.dataset.slKilled = "1";
      try {
        canvas.dataset.slW = String(canvas.width);
        canvas.dataset.slH = String(canvas.height);
        canvas.width = 0;
        canvas.height = 0;
      } catch {}
      canvas.style.display = "none";
      killed++;
    }
    return killed;
  }

  function restoreMedia() {
    for (const video of document.querySelectorAll("video[data-sl-killed='1']")) {
      video.removeAttribute("data-sl-killed");
      video.style.display = "";
    }
    for (const canvas of document.querySelectorAll("canvas[data-sl-killed='1']")) {
      canvas.removeAttribute("data-sl-killed");
      try {
        const w = Number(canvas.dataset.slW) || 300;
        const h = Number(canvas.dataset.slH) || 150;
        canvas.width = w;
        canvas.height = h;
      } catch {}
      canvas.style.display = "";
      delete canvas.dataset.slW;
      delete canvas.dataset.slH;
    }
  }

  function sweep() {
    if (!settings.enabled) return;
    if (settings.shelves) hideShelves();
    if (settings.media) killMedia();
  }

  function scheduleSweep() {
    if (!settings.enabled || sweepQueued) return;
    sweepQueued = true;
    requestAnimationFrame(() => {
      sweepQueued = false;
      sweep();
    });
  }

  function startObserver() {
    if (observer) return;
    observer = new MutationObserver(scheduleSweep);
    observer.observe(document.body, { childList: true, subtree: true });
    if (!sweepTimer) {
      sweepTimer = setInterval(sweep, 5000);
    }
  }

  function stopObserver() {
    if (observer) {
      observer.disconnect();
      observer = null;
    }
    if (sweepTimer) {
      clearInterval(sweepTimer);
      sweepTimer = null;
    }
  }

  function apply() {
    ROOT.classList.toggle("sl-on", settings.enabled);
    ROOT.classList.toggle("sl-anim", settings.enabled && settings.animations);
    ROOT.classList.toggle("sl-media", settings.enabled && settings.media);
    ROOT.classList.toggle("sl-shelves", settings.enabled && settings.shelves);
    ROOT.classList.toggle("sl-flat", settings.enabled && settings.flat);

    if (settings.enabled) {
      injectStyle();
      startObserver();
      sweep();
    } else {
      stopObserver();
      for (const el of document.querySelectorAll("[data-sl-hidden]")) {
        el.removeAttribute("data-sl-hidden");
      }
      restoreMedia();
    }
    updateButton();
    syncMenu();
  }

  function setOption(key, value) {
    if (!(key in DEFAULTS)) return;
    settings[key] = Boolean(value);
    saveSettings();
    apply();
  }

  function toggle() {
    setOption("enabled", !settings.enabled);
    try {
      Spicetify.showNotification(`Spotify Lite ${settings.enabled ? "on" : "off"}`, false, 900);
    } catch {}
  }

  function updateButton() {
    if (!topbar) return;
    try {
      topbar.button.classList.toggle("sl-topbar-on", settings.enabled);
      topbar.button.setAttribute("aria-pressed", String(settings.enabled));
      topbar.button.setAttribute(
        "aria-label",
        `Spotify Lite ${settings.enabled ? "on" : "off"}`
      );
      topbar.tippy?.setContent(
        `Spotify Lite — ${settings.enabled ? "on" : "off"} (right-click for settings)`
      );
    } catch {}
  }

  function syncMenu() {
    for (const [key, item] of Object.entries(menuItems)) {
      try {
        item.setState(Boolean(settings[key]));
      } catch {}
    }
  }

  function row(title, hint, key) {
    const wrap = document.createElement("div");
    wrap.className = "sl-row";
    const label = document.createElement("div");
    label.className = "sl-row-label";
    const name = document.createElement("span");
    name.className = "sl-row-title";
    name.textContent = title;
    const sub = document.createElement("span");
    sub.className = "sl-row-hint";
    sub.textContent = hint;
    label.append(name, sub);

    const toggleEl = document.createElement("div");
    toggleEl.className = "sl-toggle";
    toggleEl.setAttribute("role", "switch");
    toggleEl.setAttribute("tabindex", "0");
    toggleEl.setAttribute("aria-checked", String(Boolean(settings[key])));
    toggleEl.setAttribute("aria-label", title);

    const flip = () => {
      setOption(key, !settings[key]);
      toggleEl.setAttribute("aria-checked", String(Boolean(settings[key])));
    };
    toggleEl.addEventListener("click", flip);
    toggleEl.addEventListener("keydown", (event) => {
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        flip();
      }
    });

    wrap.append(label, toggleEl);
    return wrap;
  }

  function openSettings() {
    if (!Spicetify.PopupModal) return;
    const content = document.createElement("div");
    content.className = "sl-settings";
    content.append(
      row("Spotify Lite", "Master switch", "enabled"),
      row("Animations", "Instant transitions and image fades", "animations"),
      row("Video & Canvas", "Stop video canvases and cover animations", "media"),
      row("Home shelves", "Hide podcasts, audiobooks, episodes and videos", "shelves"),
      row("Flat look", "Remove blur and card shadows", "flat")
    );
    const footer = document.createElement("div");
    footer.className = "sl-footer";
    footer.textContent = `v${VERSION} · right-click the topbar icon to reopen`;
    content.append(footer);
    Spicetify.PopupModal.display({ title: "Spotify Lite", content, isLarge: false });
  }

  // Spicetify builds its top bar and menu APIs after extensions run, so wait
  // for them instead of giving up on the first try.
  function whenReady(check, run, interval = 400, timeout = 60000) {
    const startedAt = Date.now();
    const tick = () => {
      let ok = false;
      try {
        ok = Boolean(check());
      } catch {}
      if (ok) {
        run();
        return;
      }
      if (Date.now() - startedAt < timeout) setTimeout(tick, interval);
    };
    tick();
  }

  function addTopbar() {
    if (topbar) return;
    if (
      !Spicetify.Topbar?.Button ||
      !document.querySelector(".main-globalNav-historyButtons, .main-topBar-items")
    ) {
      whenReady(
        () =>
          Boolean(Spicetify.Topbar?.Button) &&
          Boolean(document.querySelector(".main-globalNav-historyButtons, .main-topBar-items")),
        addTopbar
      );
      return;
    }
    topbar = new Spicetify.Topbar.Button(
      "Spotify Lite",
      "visualizer",
      () => toggle()
    );
    try {
      topbar.button.innerHTML =
        '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M9.6 1 3 9.2h3.1L5.9 15 13 6.4H9.7L9.6 1z"/></svg>';
      topbar.button.classList.add("sl-topbar-button");
      topbar.element.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        openSettings();
      });
      topbar.element.title = "Spotify Lite";
    } catch {}
    updateButton();
  }

  function addMenu() {
    if (menuRegistered) return;
    if (!Spicetify.Menu?.SubMenu || !Spicetify.Menu?.Item) {
      whenReady(() => Boolean(Spicetify.Menu?.SubMenu && Spicetify.Menu?.Item), addMenu);
      return;
    }
    const items = [
      ["Spotify Lite", "enabled"],
      ["Animations", "animations"],
      ["Video & Canvas", "media"],
      ["Home shelves", "shelves"],
      ["Flat look", "flat"],
    ].map(([label, key]) => {
      const item = new Spicetify.Menu.Item(label, Boolean(settings[key]), () =>
        setOption(key, !settings[key])
      );
      menuItems[key] = item;
      return item;
    });
    try {
      new Spicetify.Menu.SubMenu("Spotify Lite", items, "visualizer").register();
      menuRegistered = true;
    } catch {}
  }

  window.__liteDebug = {
    version: VERSION,
    state: () => ({
      version: VERSION,
      settings: { ...settings },
      classes: ROOT.className,
      hiddenShelves: document.querySelectorAll('[data-sl-hidden="1"]').length,
      killedMedia: document.querySelectorAll("[data-sl-killed='1']").length,
      topbar: Boolean(topbar),
      menu: menuRegistered,
      videos: document.querySelectorAll("video").length,
      canvases: document.querySelectorAll("canvas").length,
    }),
    set: (key, value) => setOption(key, value),
    toggle,
    sweep,
    openSettings,
  };

  loadSettings();
  injectStyle();
  addTopbar();
  addMenu();
  apply();
  setTimeout(sweep, 800);
})();
