# Spotify Lite

A lighter Spotify for Spicetify: fewer animations, no video canvases, no heavy shelves.
Built for machines that should spend their RAM on music, not on decoration.

## What it does

| Feature | Default | What it changes |
|---|---|---|
| Animations | on | Kills CSS animations and transitions: image fades, hover zooms, skeleton shimmers, smooth scrolling |
| Video & Canvas | on | Pauses and unloads `<video>` elements, hides and zeroes `<canvas>` (Spotify Canvas, cover animations) |
| Home shelves | on | Hides podcast, audiobook, episode, show and video shelves on Home |
| Flat look | on | Removes `backdrop-filter` blur, card shadows and the home header gradient |

Everything is a toggle. Turn the master switch off and Spotify is exactly as it was.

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

3. The lightning bolt appears in the top bar. Click it to toggle Lite, right-click it for settings.

## Settings

Right-click the topbar icon (or use the profile menu → Spotify Lite) to open the panel:

- **Spotify Lite** — master switch
- **Animations** — instant transitions and image fades
- **Video & Canvas** — stop video canvases and cover animations
- **Home shelves** — hide podcasts, audiobooks, episodes and videos
- **Flat look** — remove blur and card shadows

Settings persist in `localStorage` under `spotify-lite:settings:v1`.

## Honest performance notes

An extension runs inside Spotify's renderer, so it cannot shrink Chromium's baseline
memory (roughly 450–500 MB). What it can do is remove avoidable work:

- No video decoding or canvas compositing for Canvas / cover animations
- No compositor work for hundreds of CSS animations and transitions
- No image loading for shelves you never asked for

The biggest visible win is a calmer UI and lower GPU/CPU during scrolling and track changes.

## Debug

Open DevTools (`Ctrl+Shift+I`) and use:

```js
__liteDebug.state()      // settings, classes, hidden shelves, killed media
__liteDebug.set("media", false)
__liteDebug.toggle()
__liteDebug.sweep()
__liteDebug.openSettings()
```

## Compatibility

- Spotify 1.2.x / 1.3.x with Spicetify 2.4x
- Works alongside Play Unavailable, Open in YouTube and Download Song
- No network requests, no telemetry, no external dependencies

## License

MIT
