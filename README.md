# Geyser Bobbin (G1543)

A pure vanilla **HTML / CSS / JavaScript (ES modules)** thermal-network routing puzzle built with zero frameworks, zero bundlers, zero CDNs, and procedural Web Audio synthesis.

## Run Locally

ES modules must be served over HTTP (not `file://`). From this directory run:

```bash
python -m http.server 8000
```

Then open `http://localhost:8000` in your browser.

## Controls

| Action | Mouse / Touch | Keyboard |
| --- | --- | --- |
| Move / Target Node | Drag from active spool or click target node | `WASD` / `Arrow Keys` |
| Wind / Free Re-anchor | Release drag or click visited node | `Space` / `Enter` |
| Switch Spool | Click another spool chip or bobbin | `Tab` |
| Undo (lossless thread refund) | Undo button | `Z` |
| Purge Pressure Valve | Purge button | `V` |
| Restart Level | Restart button | `R` |
| Pause / Resume | Pause button | `P` / `Esc` |
| Mute Audio | SFX button | `M` |
| Debug Drawer | `F2` button | `F2` / `` ` `` |

## Campaign — 5 Thermal Basins

1. **Level 1: Calm Basin** — `7` nodes, `1` spool, `8` target seams, `2` optional shortcut traps, `1` geyser on an optional edge, step-by-step hints.
2. **Level 2: Split Lanes** — `10` nodes, `2` spools across west/east lanes, `12` target seams, `2` optional cross-lane traps, `2` alternating linked geysers + `1` central indicator vent.
3. **Level 3: Tri-Vent Crossfire** — `9` nodes, `2` spools, `12` target seams (`14` wraps with double-wrap relays), steam-wind gusts, `4` staggered geysers, Purge costs `12` thread.
4. **Level 4: Twin Caldera** — `12` nodes, `2` spools, `16` target seams (`18` wraps), one-way directed seams, and `2` linked inverse geyser pairs.
5. **Level 5: Sovereign Basin** — `13` nodes, `3` spools, `20` target seams (`24` wraps), `6` linked alternating geysers, crosswinds, and multi-stage lock (sealing Stage A outer wings unlocks Stage B core & Spool C with `-12%` relief).

## Automated Tests

Zero-dependency tests live under `tests/` and run identically in Node and the browser:

- **Node CLI:**
  ```bash
  node ./tests/runTests.js
  ```
- **Browser:** serve the folder over HTTP and open `http://localhost:8000/tests/index.html`.
