# Clay Cats

Two clay cats, a black-and-white shorthair and an orange longhair, that follow the
pointer on desktop. They come from the Clay Cats package: `cats.js` plus the 14
sprite sheets in `assets/`, copied unchanged.

| File | Role |
| --- | --- |
| `cats.js` | The cats (site edition of the package's `cats.js`, same API) |
| `assets/{cat}-{action}.webp` | Sprite sheets: cat 0 black-and-white, 1 orange; 192×192 frames, 6 per row |
| `site.js` | The header switch, the remembered choice, and loading `cats.js` only when the cats are on |

## How it loads

`index.html` loads `site.js` with a plain deferred `<script>`. If the cats are on,
`site.js` adds `cats.js` as an ordinary script and, once it has loaded, calls
`ClayCats.mount({size: 96, speed: 310, idle: 1350, zIndex: 30})` once. Paths are
relative to the script, so the site also works under a subpath.

- **Size:** a 96 CSS px canvas per cat (smaller in very small windows); the cat itself is about 45 px wide and 65 px tall. The orange cat is drawn 7% larger.
- **Speed:** a 310 px/s trot, faster when far behind (capped at 1400 px/s), slowing over the last 40 px. The black-and-white cat reacts after 70 ms, the orange one after 190 ms and a little slower.
- **Idle:** the cats sit as they arrive; the first idle action comes 1.35 s after the pointer stops, the orange cat's about half a second later. Between actions they sit for one or two breathing cycles, twice as long once the pointer has been still for 20 s.

## Behaviour

- They run after the pointer and settle below it, one on each side. Each has its own reaction delay and pace, and they keep their order and spacing.
- Idle actions rotate: sit (breathing, blinking), groom, watch, roll, spin and nuzzle. Any real pointer move interrupts them.
- **Watch** turns the head toward the pointer: mirroring chooses the side, and the frame chooses how far the head turns.
- **Nuzzle** walks up to the pointer, rubs a cheek against it, then walks back.
- They fade near links, buttons, form fields and selected text, and hide while a dialog, fullscreen or print is active. They never take clicks (`pointer-events: none`) and are hidden from assistive technology (`aria-hidden`).
- They pause when the tab is in the background.
- Only the sit and run sheets (about 210 KB) load at first; the other 10 load once the cats sit idle. Nothing loads while the cats are off.

## Switching them off

- **Visitors:** the CATS switch in the header (keyboard operable). The choice is saved in `localStorage` under `clay-cats`.
- **Defaults:** on with a mouse or trackpad; off on touch screens and under "reduce motion". The switch is hidden on devices with no mouse or trackpad.
- **Remove from the site:** delete the `<script src="assets/claycats/site.js">` line and the `#cats-toggle` button in `index.html`.

## API

`ClayCats.mount(options)` returns the instance (or the existing one). Options:
`size`, `speed`, `idle`, `inset`, `zIndex`, `assets` (sprite folder URL ending in
`/`), `mobile` (show without a fine pointer), `force` (show despite reduced
motion), `at` ({x, y} start position), `avoid` (CSS selector of elements to fade
near). Instance methods: `play(name)`, `follow()`, `pause()`, `resume()`,
`hide()`, `show()`, `destroy()`, and the `running` property.
