# Glass island

A small bundle (React 19 + the vendored liquid-glass kit) that gives the plain-HTML Glass Room page glass controls. The page loads `bundle/glass-island.js` and `bundle/glass-island.css`. The script sets `window.__glassIsland` and fires the `glass-island-ready` event.

Always feature-detect each method. If `window.__glassIsland` is missing, use plain buttons and inputs.

## Methods

| Method | Purpose |
| --- | --- |
| `renderSwitcher(el, { items, value, onChange })` | Room view switcher (unchanged). |
| `renderButton(el, opts)` | Glass button. |
| `renderFilter(el, { items, value, onChange, size? })` | Compact filter pills with the liquid-drop selection. |
| `renderSearch(el, opts)` | Glass search field. |
| `renderRingRim(el, active)` | Ring card rim (unchanged). |
| `springy(el, opts)` | Spring squash, lift and open on any HTML element. Returns `cleanup()`. |
| `unmount(el)` | Unmount anything rendered into `el` (unchanged). |

### renderButton(el, opts)

- `label: string`, `onClick()`, optional `className`, `ariaLabel`.
- `variant: 'primary' | 'secondary' | 'quiet'`. Primary is ink, secondary is white with an outline, quiet is a light glass pill.
- `size: 'md' | 'sm'` (default `md`). Heights 42 px and 34 px.
- `icon: 'back' | 'forward' | 'rooms'`. Back and rooms sit before the label; forward sits after it.

### renderFilter(el, { items: [{ value, label, count? }], value, onChange(value), size?: 'sm' })

Arrow keys move the selection. One tab stop. Call again with the new `value` to update.

### renderSearch(el, { placeholder, value, onInput(value), onClear(), onSubmit?(value) })

- The field swells slightly on focus. The clear (x) button appears when there is text; Escape also clears.
- `onInput` fires on every change, and once at the end of an IME composition (not during it). `value` seeds the field and follows later calls, except while composing.
- Enter fires `onSubmit`. Clear returns focus to the input.

### springy(el, { press?, hover?, open? }) returns cleanup()

- `press`: squash about 5 percent while the pointer is down. A quick tap holds the squash for at least 90 ms.
- `hover`: lift 2 px for a mouse pointer (not touch).
- `open`: when `[open]` or `.open` changes on `el`, spring in from the top edge (opening starts 4.5 percent small; closing bumps 2.5 percent).
- Only `transform` on `el` changes (it keeps any inline transform you set before). Total deformation is capped at 6 percent.
- Interruptible: a spring keeps its position and speed when its target changes mid-flight.
- Fixed 1/240 s step on one `requestAnimationFrame` loop. The loop stops when everything is at rest and `will-change` is released.
- Does nothing under `prefers-reduced-motion: reduce`. Cleanup restores the element's original transform.

## Fallbacks

- No WebGL2: the kit draws its CSS look (solid or blurred pills, no refraction). To test, open `demo.html?nogl`, which makes `getContext('webgl2')` return null.
- Reduced motion: `springy` is inert and the search swell and clear pop have no transition. The kit freezes its own springs at their targets.

## Rebuild

```
cd design/directions/glass-room/lab
npm install
npm run build        # writes bundle/glass-island.js and .css
```

Commit `bundle/`. `node_modules/` is ignored. Preview `demo.html` with `python3 -m http.server 4812 --bind 127.0.0.1 --directory design` and open `/directions/glass-room/lab/demo.html`.

## Kit source

`src/liquid-glass/` is vendored verbatim from the skills repository (`animation-graph-designer/assets/liquid-glass-ui`), MIT, see `src/liquid-glass/LICENSE`. Do not edit it; put changes in `src/island.tsx` and `src/island.css`.
