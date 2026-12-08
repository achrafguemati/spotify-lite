/* Spotify Lite v1.1.4
 * A lighter Spotify: no animations, no video canvases, no heavy shelves.
 * https://github.com/achrafguemati/spotify-lite
 */
(function SpotifyLite() {
  "use strict";

  if (window.__spotifyLiteLoaded) return;
  window.__spotifyLiteLoaded = true;

  const VERSION = "1.1.4";
  const STORE_KEY = "spotify-lite:settings:v1";
  const ROOT = document.documentElement;
  const STYLE_ID = "spotify-lite-style";

  const DEFAULTS = {
    enabled: true,
    animations: true,
    media: true,
    shelves: true,
    flat: true,
    render: false,
  };

  // Shelves that cost space and bandwidth without being music. English and
  // Arabic titles are both matched because Spotify localizes shelf names.
  const SHELF_BLOCK =
    /\b(?:podcasts?|audiobooks?|episodes?|shows?|videos?|documentar(?:y|ies)|live events?|merch)\b|بودكاست|بوكاست|كتب صوتية|حلقات|مسلسلات|فيديو|وثائقي|بث مباشر/i;

  // Spotify renames these occasionally; try the known shapes instead of
  // depending on a single class that can disappear overnight.
  const SHELF_SELECTORS = ['[data-testid="component-shelf"]', ".main-shelf-shelf"];

  let settings = { ...DEFAULTS };
  let observer = null;
  let sweepTimer = null;
  let sweepQueued = false;
  let lastSweepAt = 0;
  let topbar = null;
  let menuItems = {};
  let menuRegistered = false;
  let homeEl = null;
  let scrollTimer = null;
  const tunedImages = new WeakSet();
  let lastFocusEl = null;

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
    const head = document.head || document.documentElement;
    if (!head) return;
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = `
      html.sl-on.sl-anim *,
      html.sl-on.sl-anim *::before,
      html.sl-on.sl-anim *::after {
        animation: none !important;
        transition: none !important;
      }

      html.sl-on.sl-anim {
        scroll-behavior: auto !important;
      }

      /* Themes can re-blur the five sticky surfaces on every scroll frame.
         A solid surface is cheaper and this client does not need the blur. */
      html.sl-on.sl-flat {
        --header-filters: none !important;
      }
      html.sl-on.sl-flat .main-topBar-background,
      html.sl-on.sl-flat .main-home-filterChipsSection,
      html.sl-on.sl-flat .main-entityHeader-container,
      html.sl-on.sl-flat .main-trackList-trackListHeader,
      html.sl-on.sl-flat .main-nowPlayingBar-container {
        backdrop-filter: none !important;
        -webkit-backdrop-filter: none !important;
      }

      /* Home cards carry a play button whose tooltip is repositioned on every
         scroll frame. Hide it only while the page is actually scrolling. */
      html.sl-on .sl-scrolling .main-card-PlayButtonContainer {
        display: none !important;
      }

      /* Opt-in: let the browser skip layout and paint for shelves far below
         the fold. contain-intrinsic-size keeps the scrollbar stable. */
      html.sl-on.sl-render [data-testid="component-shelf"],
      html.sl-on.sl-render .main-shelf-shelf {
        content-visibility: auto;
        contain-intrinsic-size: auto 284px;
      }

      html.sl-on.sl-media video,
      html.sl-on.sl-media .main-trackCanvas,
      html.sl-on.sl-media [data-testid="canvas"],
      html.sl-on.sl-media [data-testid="video-canvas"],
      html.sl-on.sl-media .cover-art canvas {
        display: none !important;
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
      .sl-stats {
        font-size: 11px;
        opacity: 0.5;
      }
      .sl-hint {
        font-size: 12px;
        line-height: 1.45;
        opacity: 0.75;
      }
      .sl-hint[data-warn="1"] {
        color: var(--spice-notification-error, #f15e6c);
        opacity: 1;
      }
      .sl-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
      }
      .sl-reset {
        align-self: flex-start;
        padding: 6px 12px;
        border-radius: 999px;
        border: 1px solid var(--spice-button-disabled, rgba(127, 127, 127, 0.35));
        background: transparent;
        color: var(--spice-text, #fff);
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
      }
      .sl-reset:hover {
        border-color: var(--spice-button, #1ed760);
      }
      .sl-toggle {
        position: relative;
        width: 38px;
        height: 22px;
        flex: 0 0 38px;
        border-radius: 11px;
        background: var(--spice-button-disabled, rgba(127, 127, 127, 0.35));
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
        background: var(--spice-text, #fff);
        transition: transform 0.15s ease;
      }
      .sl-toggle[aria-checked="true"] {
        background: var(--spice-button, #1ed760);
      }
      .sl-toggle[aria-checked="true"]::after {
        transform: translateX(16px);
        background: #000;
      }
      .sl-toggle:focus-visible {
        outline: 2px solid var(--spice-button, #1ed760);
        outline-offset: 2px;
      }
    `;
    try {
      head.appendChild(style);
    } catch {}
  }

  function queryAll(selectors) {
    const out = [];
    const seen = new Set();
    for (const sel of selectors) {
      let list = [];
      try {
        list = document.querySelectorAll(sel);
      } catch {
        continue;
      }
      for (const el of list) {
        if (seen.has(el)) continue;
        seen.add(el);
        out.push(el);
      }
    }
    return out;
  }

  function shelfTitle(el) {
    const node = el.querySelector("h2, h3, h4, .main-shelf-title, [data-testid='shelf-title']");
    return (node?.textContent || "").trim();
  }

  function hideShelves() {
    let hidden = 0;
    for (const el of queryAll(SHELF_SELECTORS)) {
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

  function showShelves() {
    for (const el of document.querySelectorAll("[data-sl-hidden]")) {
      el.removeAttribute("data-sl-hidden");
    }
  }

  // Only canvases that Spotify uses for artwork or Canvas are touched. A
  // generic canvas can be a QR code or another UI surface, so it is left alone.
  const MEDIA_CANVAS =
    "canvas.main-trackCanvas, canvas[data-testid='canvas'], canvas[data-testid='video-canvas'], .main-trackCanvas canvas, [data-testid='canvas'] canvas, [data-testid='video-canvas'] canvas, .cover-art canvas";

  function killMedia() {
    let killed = 0;
    for (const video of document.querySelectorAll("video")) {
      if (!video.isConnected || video.dataset.slKilled === "1") continue;
      video.dataset.slKilled = "1";
      video.dataset.slDisplay = video.style.display || "";
      video.dataset.slSrc = video.getAttribute("src") || "";
      try {
        video.pause();
        video.removeAttribute("src");
        video.load();
      } catch {}
      video.style.display = "none";
      killed++;
    }
    for (const canvas of document.querySelectorAll(MEDIA_CANVAS)) {
      if (!canvas.isConnected || canvas.dataset.slKilled === "1") continue;
      // Leave tiny canvases alone: they are usually icons, not media.
      if (canvas.width <= 32 && canvas.height <= 32) continue;
      canvas.dataset.slKilled = "1";
      canvas.dataset.slDisplay = canvas.style.display || "";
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
      video.style.display = video.dataset.slDisplay || "";
      const src = video.dataset.slSrc;
      if (src && !video.getAttribute("src")) {
        try {
          video.setAttribute("src", src);
        } catch {}
      }
      delete video.dataset.slSrc;
      delete video.dataset.slDisplay;
    }
    for (const canvas of document.querySelectorAll("canvas[data-sl-killed='1']")) {
      canvas.removeAttribute("data-sl-killed");
      try {
        if (canvas.isConnected) {
          canvas.width = Number(canvas.dataset.slW) || 300;
          canvas.height = Number(canvas.dataset.slH) || 150;
        }
      } catch {}
      canvas.style.display = canvas.dataset.slDisplay || "";
      delete canvas.dataset.slW;
      delete canvas.dataset.slH;
      delete canvas.dataset.slDisplay;
    }
  }

  function tuneImages() {
    // document.images is a live collection; a WeakSet keeps this O(new images)
    // instead of re-querying the whole tree on every sweep.
    for (const img of document.images) {
      if (tunedImages.has(img)) continue;
      tunedImages.add(img);
      try {
        img.decoding = "async";
      } catch {}
    }
  }

  // Home cards show a play button whose tooltip is repositioned every scroll
  // frame. Hide it for the duration of the scroll and restore it afterwards.
  function onScroll() {
    if (!settings.enabled) return;
    if (!homeEl || !homeEl.isConnected) {
      homeEl = document.querySelector('[data-testid="home-page"]');
    }
    if (!homeEl) return;
    homeEl.classList.add("sl-scrolling");
    if (scrollTimer) clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => {
      scrollTimer = null;
      homeEl?.classList.remove("sl-scrolling");
    }, 160);
  }

  function sweep() {
    if (!settings.enabled) return;
    if (settings.shelves) hideShelves();
    if (settings.media) killMedia();
    tuneImages();
  }

  function scheduleSweep() {
    if (!settings.enabled || sweepQueued) return;
    sweepQueued = true;
    const wait = Math.max(0, 250 - (Date.now() - lastSweepAt));
    setTimeout(() => {
      sweepQueued = false;
      if (!settings.enabled) return;
      lastSweepAt = Date.now();
      sweep();
    }, wait);
  }

  function startObserver() {
    if (observer) return;
    if (document.hidden) return;
    if (!document.body) {
      whenReady(() => Boolean(document.body), startObserver, 200, 10000);
      return;
    }
    try {
      observer = new MutationObserver(scheduleSweep);
      observer.observe(document.body, { childList: true, subtree: true });
    } catch {
      observer = null;
    }
    if (!sweepTimer) {
      sweepTimer = setInterval(() => {
        // A theme change or an app rebuild can detach the topbar button.
        // Recreate it instead of leaving the user without a switch.
        if (topbar && !topbar.element?.isConnected) {
          topbar = null;
          addTopbar();
        }
        sweep();
      }, 5000);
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
    ROOT.classList.toggle("sl-render", settings.enabled && settings.render);

    if (settings.enabled) {
      injectStyle();
      startObserver();
      // Turning one option off must undo what it hid while it was on.
      if (!settings.shelves) showShelves();
      if (!settings.media) restoreMedia();
      sweep();
    } else {
      stopObserver();
      showShelves();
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
    refreshModal();
  }

  function modalHintText() {
    if (!settings.enabled) return "Lite is off — Spotify is running untouched.";
    const active = ["animations", "media", "shelves", "flat", "render"].filter(
      (key) => settings[key]
    );
    if (!active.length) {
      return "No optimization is active. Turn on the options you want, or use Recommended settings.";
    }
    return `${active.length} of 5 optimizations active. Every change is reversible.`;
  }

  function refreshModal() {
    const modal = document.querySelector(
      '.GenericModal.spicetify-popup[aria-label="Spotify Lite"]'
    );
    if (!modal) return;
    for (const toggle of modal.querySelectorAll(".sl-toggle")) {
      const key = toggle.dataset.key;
      if (key) toggle.setAttribute("aria-checked", String(Boolean(settings[key])));
    }
    const hint = modal.querySelector(".sl-hint");
    if (hint) {
      hint.textContent = modalHintText();
      hint.dataset.warn = settings.enabled && !["animations", "media", "shelves", "flat", "render"].some((key) => settings[key]) ? "1" : "0";
    }
    const stats = modal.querySelector(".sl-stats");
    if (stats) {
      const heap = performance.memory
        ? Math.round(performance.memory.usedJSHeapSize / 1048576)
        : null;
      stats.textContent = `${heap ? heap + " MB heap" : "heap n/a"} · ${document.querySelectorAll("*").length} elements · ${document.querySelectorAll('[data-sl-hidden="1"]').length} shelves hidden`;
    }
  }

  function applyRecommended() {
    for (const key of Object.keys(DEFAULTS)) settings[key] = DEFAULTS[key];
    saveSettings();
    apply();
    refreshModal();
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
        `Spotify Lite — ${settings.enabled ? "on" : "off"} (click for settings)`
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
    toggleEl.dataset.key = key;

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
    // Never stack our own modal if it is already open.
    for (const old of document.querySelectorAll(
      '.GenericModal.spicetify-popup[aria-label="Spotify Lite"]'
    )) {
      old.remove();
    }
    lastFocusEl = document.activeElement;
    const content = document.createElement("div");
    content.className = "sl-settings";
    content.append(
      row("Spotify Lite", "Master switch", "enabled"),
      row("Animations", "Instant transitions and image fades", "animations"),
      row("Video & Canvas", "Stop video canvases and cover animations", "media"),
      row("Home shelves", "Hide podcasts, audiobooks, episodes and videos", "shelves"),
      row("Flat look", "Remove blur and card shadows", "flat"),
      row("Offscreen rendering", "Skip layout for shelves far below the fold", "render")
    );
    const footer = document.createElement("div");
    footer.className = "sl-footer";
    footer.textContent = `v${VERSION} · click the topbar icon to reopen`;

    const stats = document.createElement("div");
    stats.className = "sl-stats";
    const heap = performance.memory
      ? Math.round(performance.memory.usedJSHeapSize / 1048576)
      : null;
    stats.textContent = `${heap ? heap + " MB heap" : "heap n/a"} · ${document.querySelectorAll("*").length} elements · ${document.querySelectorAll('[data-sl-hidden="1"]').length} shelves hidden`;

    const hint = document.createElement("div");
    hint.className = "sl-hint";
    hint.textContent = modalHintText();

    const actions = document.createElement("div");
    actions.className = "sl-actions";
    const recommended = document.createElement("button");
    recommended.className = "sl-reset";
    recommended.textContent = "Recommended settings";
    recommended.addEventListener("click", () => {
      applyRecommended();
      hint.textContent = modalHintText();
      hint.dataset.warn = "0";
    });
    actions.append(recommended);

    content.append(hint, footer, stats, actions);
    try {
      Spicetify.PopupModal.display({ title: "Spotify Lite", content, isLarge: false });
      refreshModal();
      wireClose();
    } catch {
      Spicetify.showNotification?.("Could not open Spotify Lite settings", true);
    }
  }

  // Spicetify's PopupModal.hide() calls Spicetify.ReactDOM.unmountComponentAtNode,
  // but this build does not expose ReactDOM, so hide() throws before removing
  // anything and the X button appears dead. Close the modal ourselves.
  function closePopup(modal) {
    try {
      Spicetify.PopupModal?.hide?.();
    } catch {}
    if (modal?.isConnected) modal.remove();
    // Return focus to whatever opened the panel (usually the topbar button).
    try {
      if (lastFocusEl?.isConnected) lastFocusEl.focus({ preventScroll: true });
    } catch {}
    lastFocusEl = null;
  }

  function wireClose() {
    const modal = document.querySelector(
      '.GenericModal.spicetify-popup[aria-label="Spotify Lite"]'
    );
    if (!modal) {
      whenReady(
        () =>
          Boolean(
            document.querySelector('.GenericModal.spicetify-popup[aria-label="Spotify Lite"]')
          ),
        wireClose,
        50,
        2000
      );
      return;
    }
    const closeBtn = modal.querySelector(
      '[aria-label="Close"], [class*="spicetify-popup-close"]'
    );
    const onClose = (event) => {
      event?.preventDefault?.();
      event?.stopPropagation?.();
      document.removeEventListener("keydown", onKey, true);
      closePopup(modal);
    };
    const onKey = (event) => {
      if (!modal.isConnected) {
        document.removeEventListener("keydown", onKey, true);
        return;
      }
      if (event.key === "Escape") onClose(event);
    };
    closeBtn?.addEventListener("click", onClose, true);
    document.addEventListener("keydown", onKey, true);
    modal.addEventListener("click", (event) => {
      if (event.target === modal) onClose(event);
    });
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
    if (topbar?.element?.isConnected) return;
    if (topbar) topbar = null;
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
      () => openSettings()
    );
    try {
      topbar.button.innerHTML =
        '<svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M9.6 1 3 9.2h3.1L5.9 15 13 6.4H9.7L9.6 1z"/></svg>';
      topbar.button.classList.add("sl-topbar-button");
      topbar.element.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        openSettings();
      });
      topbar.element.title = "Spotify Lite settings";
      // Spicetify's Button caches its host element at definition time; after a
      // rebuild that host can be detached. Put the button where it is visible.
      const host = document.querySelector(".main-globalNav-historyButtons, .main-topBar-items");
      if (!topbar.element.isConnected && host) host.append(topbar.element);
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
      ["Offscreen rendering", "render"],
    ].map(([label, key]) => {
      const item = new Spicetify.Menu.Item(label, Boolean(settings[key]), () =>
        setOption(key, !settings[key])
      );
      menuItems[key] = item;
      return item;
    });
    try {
      const recommendedItem = new Spicetify.Menu.Item("Recommended settings", false, () => {
        applyRecommended();
        try {
          recommendedItem.setState(false);
        } catch {}
      });
      new Spicetify.Menu.SubMenu("Spotify Lite", [...items, recommendedItem], "visualizer").register();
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
      observer: Boolean(observer),
      timer: Boolean(sweepTimer),
      videos: document.querySelectorAll("video").length,
      canvases: document.querySelectorAll("canvas").length,
    }),
    metrics: () => ({
      heapMb: performance.memory
        ? Math.round(performance.memory.usedJSHeapSize / 1048576)
        : null,
      elements: document.querySelectorAll("*").length,
      hiddenShelves: document.querySelectorAll('[data-sl-hidden="1"]').length,
      killedMedia: document.querySelectorAll("[data-sl-killed='1']").length,
    }),
    // Selector health: if Spotify renames a class, this shows which of our
    // hooks went dark instead of failing silently.
    health: () => ({
      styleInjected: Boolean(document.getElementById(STYLE_ID)),
      topbarHost: Boolean(
        document.querySelector(".main-globalNav-historyButtons, .main-topBar-items")
      ),
      homePage: Boolean(document.querySelector('[data-testid="home-page"]')),
      shelvesTestId: document.querySelectorAll('[data-testid="component-shelf"]').length,
      shelvesClass: document.querySelectorAll(".main-shelf-shelf").length,
      mediaCanvas: document.querySelectorAll(MEDIA_CANVAS).length,
      videos: document.querySelectorAll("video").length,
      images: document.images.length,
      modalOpen: Boolean(
        document.querySelector('.GenericModal.spicetify-popup[aria-label="Spotify Lite"]')
      ),
    }),
    set: (key, value) => setOption(key, value),
    reset: () => {
      for (const key of Object.keys(DEFAULTS)) settings[key] = DEFAULTS[key];
      saveSettings();
      apply();
    },
    toggle,
    sweep,
    openSettings,
  };

  loadSettings();
  injectStyle();
  addTopbar();
  addMenu();
  apply();
  document.addEventListener("scroll", onScroll, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => {
    if (!settings.enabled) return;
    if (document.hidden) {
      stopObserver();
    } else {
      startObserver();
      sweep();
    }
  });
  setTimeout(sweep, 800);
})();
