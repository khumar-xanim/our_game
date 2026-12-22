# Red Thread, Live Wire

A third-person, tag-team action game with story cutscenes, played in the browser.

### ▶ [Play it here: khumar-xanim.github.io/our_game](https://khumar-xanim.github.io/our_game/)

Nothing to install. The game runs best in a desktop browser (Chrome, Edge or Firefox) with sound on.

The night before the Festival of Lights, the city goes dark. Switch between **Kade**, an electrician who fights with lightning, and **Wren**, a knitter with a steel hook on razor-strong silk. Together they bring the city's lights back on over four chapters, ending in a boss fight against the man who cut them.

## Controls

The same guide is in the game under **Controls**, on the title screen and in the pause menu.

### Keyboard & mouse

| Key | Action |
|---|---|
| `W` `A` `S` `D` | Move |
| Mouse / `←` `→` | Camera |
| `Space` | Jump |
| `Shift` | Dodge (brief invulnerability) |
| Left click / `J` | Light attack (3-hit combo) |
| Right click / `K` | Heavy attack (also in the air) |
| `E` | Power 1: Chain Lightning (Kade) / Hook & Yank (Wren) |
| `Q` | Power 2: Arc Pulse (Kade) / Stitch (Wren) |
| `F` | Guard: Absorb & Reflect (Kade) / Tape-Measure Parry (Wren) |
| `Tab` / `C` | Switch character |
| `R` | Red Thread, the tag-team ultimate (when Sync is full) |
| `T` / middle click | Lock on / off |
| `Esc` / `P` | Pause |

In cutscenes, `Space`, `Enter` or a click moves the dialogue on, and `Esc` skips the scene.

### Gamepad

| Button | Action |
|---|---|
| Left stick | Move |
| Right stick | Camera |
| A | Jump |
| B | Dodge |
| X / Y | Light / Heavy attack |
| RB / RT | Power 1 / Power 2 |
| LB | Guard |
| LT | Switch character |
| D-pad ↑ | Red Thread ultimate |
| R3 | Lock on |
| Start | Pause / skip cutscene |

## Fighting as a team

- **Wren** binds and hooks enemies, and **Kade** shocks them. Bound enemies take double electric damage.
- **Live Wire:** hook an enemy with Wren, then switch. Kade sends current down the silk.
- **Pincushion:** shock enemies with Kade, then switch. Wren skewers everything that's stunned.
- Kade's guard catches energy bolts and throws them back. Every hit he takes charges his quartz armour.
- Shields block lightning, but Wren's hook rips them off.

## Running it locally

The game is plain HTML and JavaScript with no build step. Serve the folder with any static web server, for example:

```
python -m http.server
```

Then open http://localhost:8000. An internet connection is still needed, because the 3D library (Three.js) and the fonts load from a CDN.
