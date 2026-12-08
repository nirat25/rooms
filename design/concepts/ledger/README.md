# Ledger

Open `index.html`. Views: glass edge tabs or `#timeline`, `#decision`, `#board`. "replay" controls (bottom right, hidden with `?clean=1`) re-run the motions. `?theme=dark` forces dark.

- **Seed string:** `55j42q1rz03a405pw562py7ciit51b877get57hdqigj0sx9`
  Read as: dense numbers (`55`, `42`, `03`, `405`, `562`, `51`, `877`) suggested numbered entries and page numbers; the lone letters between them suggested initials and signatures.
- **Named inspiration:** a bound laboratory notebook: numbered pages, dated entries, witnessed signatures, pasted-in slips, a rubber stamp.
- **Governing idea:** the room is a notebook where every entry is signed by the person and the AI that wrote it, and a decision is a page.

## IA and hierarchy

- **Spatial model:** a page with a ruled margin. Left margin carries entry number, date and glyph; the body carries the entry. Decision view is a two-page spread with a fold. Board is a register of three columns.
- **Timeline:** entries newest first, numbered (No. 010 down to 001). The newest entry holds a pasted result slip (4.6% against 4%) and the stamp. Signatures are italic in the person's ink colour: "Sam with Cursor on sam-mbp". The 5 quotes are pasted slips behind a native `<details>`. Reply to the T-2 message sits behind a margin rule.
- **Filters:** "In the hand of" followed by four names (underline draws on hover or select) plus a native kind `<select>`.
- **Decision spread:** left page: decision, options with a drawn tick and a struck-out cut option, agreement as four signature lines. Right page: result slip and stamp, evidence slips with author, impact table (implements, derived from). The stamp is the status.
- **Board:** Open, Claimed, Done as ruled columns of index cards. Each card has person-colour top rule, signature, AI and machine, wait note, decision served. Done cards carry a drawn signature stroke.
- **Glyphs:** in the margin on the rule: circle, tall bar (decision), square (check result), open square (check due).

## Type, colour

- Newsreader (serif, optical sizes, italic for titles and signatures). JetBrains Mono for ids, dates, machines.
- Warm paper `#f5efdf`, slips `#fffcf3`, near-black ink. Person inks: Maya aubergine, Dev blue-black, Sam green, Lena ochre. The only alert colour is the stamp red `#b3261e`.
- Dark: brown-black paper, brightened inks, stamp loses multiply blending.

## Where glass is used

Edge view tabs (vertical stack on desktop with a sliding thumb; a bottom bar below 1180 px), the composer, and the dialog. Paper pages themselves are solid; a paper fade sits under the composer. Solid fallback via `@supports`.

Real React build: `GlassTabs` (edge tabs, vertical orientation may need a prop change), `GlassInput` + `GlassButton` (composer), `GlassDialog` (person dialog).

## Motions (reduced-motion safe)

1. **Arrival:** an entry opens up and its title, text and signature are written in left to right with clip-path reveals (`source-components/rectangular-text-reveal` and `focus-text` as references).
2. **Hand-off:** card travels from Claimed to Done by FLIP with a slight lift and tilt (`source-components/gsap-flip-card`), then the signature stroke draws.
3. **Stamp:** "Reopen proposed" slams in (scale 2.4 to 1, rotation settles), and the spread dips 3 px at impact.

Also: `liquid-glass-ui/tabs`, `make-interfaces-feel-better` (remove before adding: no paper texture, no drop caps).

## Risks

Strongest: signatures and stamps make authorship and the status feel official, which matches the product. Risk: the metaphor is warm and slow; dense rooms (hundreds of entries) lose scan speed, and the two-page spread needs a good single-page mobile form (done here as a stack).
