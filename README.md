# Spotify Lite

A lighter Spotify for Spicetify: fewer animations, no video canvases, no heavy shelves.
Built for machines that should spend their RAM on music, not on decoration.

## What it does

| Feature | Default | What it changes |
|---|---|---|
| Animations | on | Kills CSS animations and transitions: image fades, hover zooms, skeleton shimmers, smooth scrolling |
| Video & Canvas | on | Pauses and unloads `<video>`, zeroes Spotify's media canvases (Canvas, cover art); icon and QR canvases are untouched |
| Home shelves | on | Hides podcast, audiobook, episode, show and video shelves on Home |
| Flat look | on | Removes `backdrop-filter` blur, card shadows and the home header gradient |
| Offscreen rendering | off | Lets Chromium skip layout and paint for Home shelves far below the fold (`content-visibility: auto`). Measured slower while scrolling in this client — keep it off unless your machine disagrees |

Everything is a toggle. Turn the master switch off and Spotify is exactly as it was.
The panel includes a **Recommended settings** button, a live status hint, and stats (heap,
element count, hidden shelves).

Lite also pauses its DOM observer while the Spotify window is hidden, hides Home card play
buttons only while you are actively scrolling, and marks images `decoding="async"`.

## Install

1. Copy `spotify-lite.js` to your Spicetify extensions folder:

   ```
   %APPDATA%\spicetify\Extensions\
   ```

2. Add it to the extension list:

   ```powershell
   spicetify config extensions spotify-lite.js
   spicetify apply
   ```

3. The lightning bolt appears in the top bar. Click it to open the settings panel.

## Settings

Click the lightning bolt in the top bar (or use the profile menu → Spotify Lite) to open the panel.
Close it with the **X**, **Escape**, or a click outside the panel.

- **Spotify Lite** — master switch
- **Animations** — instant transitions and image fades
- **Video & Canvas** — stop video canvases and cover animations
- **Home shelves** — hide podcasts, audiobooks, episodes and videos
- **Flat look** — remove blur and card shadows
- **Offscreen rendering** — skip layout for Home shelves below the fold

Every switch is independent and reversible. **Recommended settings** turns on Animations,
Video & Canvas, Home shelves and Flat look, and leaves Offscreen rendering off. If Lite is
on but every optimization is off, the panel shows a warning hint instead of pretending
something is being saved.

Settings persist in `localStorage` under `spotify-lite:settings:v1`.

## Honest performance notes

An extension runs inside Spotify's renderer, so it cannot shrink Chromium's baseline
memory (roughly 450–500 MB). What it can do is remove avoidable work.

Measured on this machine (Spotify 1.3.13, 7 s of continuous Home scrolling, Lite on vs off,
same session, window forced visible):

| Metric | Lite off | Lite on |
|---|---|---|
| GPU process CPU | 15.6–22.8% of a core | 9.6–12.7% |
| Renderer CPU | 79–120% | 76–87% |
| Dropped frames (>33 ms) | 0 | 0 |

Earlier, a 6-property universal animation override tripled style recalculation on navigation
(3.43 s vs 0.77 s baseline). The current two-property shorthand measures at baseline
(0.17 s first pass, 0.03 s warm), with zero `transitionend` events.

The biggest visible win is a calmer UI and lower GPU/CPU during scrolling and track changes.

## Debug

Open DevTools (`Ctrl+Shift+I`) and use:

```js
__liteDebug.state()      // settings, classes, hidden shelves, killed media
__liteDebug.metrics()    // heap MB, element count, hidden shelves
__liteDebug.health()     // selector coverage (spots dead hooks after Spotify updates)
__liteDebug.set("media", false)
__liteDebug.toggle()
__liteDebug.sweep()
__liteDebug.reset()
__liteDebug.openSettings()
```

## Compatibility

- Spotify 1.2.x / 1.3.x with Spicetify 2.4x
- Works alongside Play Unavailable, Open in YouTube and Download Song
- No network requests, no telemetry, no external dependencies

## License

MIT
