# 🕳️ Chute

A falling-block puzzle in a neon shaft, somewhere in space. You look down into the
shaft, pieces sink towards the floor, you slide, turn and tip them. Fill a whole
layer and it disappears in a flash of light. Leave holes and it gets crowded.

**The first official headphonebear game.** 🐻🎧

![Chute: a neon wireframe shaft in front of a dark nebula, a yellow piece falling, coloured layers below](docs/screenshot.jpg)

## Play

**👉 [chute.headphonebear.de](https://chute.headphonebear.de)**

It runs in any current browser with WebGL 2, with keyboard, gamepad or your fingers.
Tested on a PC, an Xbox and an old Android phone. No account,
no tracking, no server behind it, nothing is loaded from anywhere else.

A start screen asks how wide (4 to 7) and how deep (8, 12 or 16) the shaft shall
be, and how fast. **Calm** is always two seconds per layer. **Rising** gets a step
faster every 5 layers, down to 0.8 seconds.

| | Keyboard | Controller (Xbox layout) |
|---|---|---|
| Slide | arrow keys | left stick / d-pad |
| Turn | `A` `D` | `X` `B` |
| Tip over | `W` `S` | `LB` `RB` |
| Drop | `Space` | `A` |
| Pause | `Esc` | `☰` |
| Look around | `Q` `E`, `Z` `X` (`Y` `X` on a German keyboard) | right stick |
| Reset the view | `T` | `Y` |
| Back to the start screen (when paused or full) | `M` | `Y` |
| Colours by height / by piece | `C` | `⧉` |

On phones and tablets: **drag one finger** to slide the piece, **two fingers** to look
around, and use the buttons for turning, tipping and dropping.

Landed cubes are coloured **by height**: same colour means same layer, and a lonely
blue spot between turquoise ones is a deep hole. White frames show where the piece
will land.

Options go into the address, for example `?w=5&lang=en`:

| | |
|---|---|
| `w=4` … `w=7` | width of the shaft (default 4; 5 is serious) |
| `d=8`, `d=12`, `d=16` | depth of the shaft (default 12) |
| `speed=calm`, `speed=rising` | the two speeds (default rising) |
| `lang=de`, `lang=en` | language (default: your browser's) |
| `glow=0`, `space=0` | no neon, no nebula, for slow devices |
| `fps=1` | show pictures per second (typical · slow moments) |
| `touch=1`, `touch=0` | force the touch buttons on or off |

## Run it yourself

Static files, no build step. Any web server will do:

```bash
python3 -m http.server 8765   # then open http://localhost:8765
node --test                   # the rules, tested without a screen
```

## How it is built

| File | What it does |
|---|---|
| `game.js` | the rules: no graphics, no keys, no clock |
| `main.js` | draws what the rules say, and turns input into moves |
| `menu.js` | the start screen |
| `space.js` | nebula and stars |
| `common/input.js` | keyboard and gamepads become actions |
| `common/touch.js` | fingers become actions, too |
| `common/glow.js` | the neon glow |
| `texts.js`, `version.js` | words and version number |
| `deploy/` | how it runs on chute.headphonebear.de (nginx behind Traefik) |

Rules and picture are strictly separate. A piece *jumps* to its new position at once,
only the picture glides after it, so the game never feels slower than your fingers.

3D by [three.js](https://threejs.org) (MIT, unchanged copy in `vendor/three`).

## License

Copyright © 2026 headphonebear.

[PolyForm Noncommercial 1.0.0](LICENSE.md). In short: play it, fork it, change it,
share it, as long as it is not commercial and the `Required Notice` line stays in.
This makes Chute *source-available*, not "open source" in the strict sense.

**Want to make money with it?** Ask first: headphonebear@proton.me. The bear wants
his share. 🍯

`vendor/three` is not covered by this; it keeps its own MIT license.

## Credits

Made by **headphonebear**: idea, controls, playtesting, and the 124-layer record (506 pieces).
Built with **Claude**. To the sound of Cluster, Air and Underworld.
