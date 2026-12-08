# Rooms: R4-T1 concept directions

Same content in all three (Acme, Pro launch; Timeline, Decision page, Board). Each is a self-contained `index.html` with its own README and `shots/` folder. Each seed string came from `/dev/urandom` in the shell; each README says how it shaped the direction.

| | Line | Ledger | Dispatch |
|---|---|---|---|
| Inspiration | Transit signage, departures board | Bound lab notebook | Newspaper front page, magazine cover |
| Governing idea | A room is a route; a decision is an interchange | A room is a notebook; every entry is signed; a decision is a page | A room is a front page; what changed is the headline |
| Spatial model | One vertical trunk with a date gutter | Ruled page with margin; two-page spread; register columns | Editorial grid with a byline column |
| Hierarchy by | Position on the line; one black plate | Entry order and page structure | Type size and column span |
| Timeline | Stops on a line, month zones | Numbered signed entries, pasted slips | Lead headline plus uneven story grid |
| Decision | Interchange: lines leave a D-1 bar | Spread: options and signatures left, evidence and impact right | Article with highlighter banner and pull-quotes |
| Board | Dark departures board, rows by status | Index cards in three ruled columns | Newspaper columns, no boxes |
| Navigation glass | Floating top bar with sliding tab thumb | Edge tabs (bottom bar on narrow) | Bottom dock: tabs and composer in one |
| Signature motion | Station draws onto the route; split-flap status | Entry written in; stamp slam | Colour block reveals headline; status word rolls |
| Type | Archivo condensed, Plex Mono | Newsreader, JetBrains Mono | Schibsted Grotesk, Instrument Serif, DM Mono |
| Strongest at | Showing time and impact (links) | Showing authorship and sign-off | Showing "what changed now" |
| Main risk | Loud capitals; one time axis | Slow, warm; weaker for large rooms | Needs one clear lead item |

Shared: glyph grammar kept (circle item, bar decision, square check result; open square for check due). One colour per person, fixed within each concept. Glass only on navigation, tabs, composer and dialog, with a solid `@supports` fallback and a paper fade under the composer. Light and dark. Checked at 1440 and 390 px with no horizontal overflow and no console errors.

Not achievable in static HTML: the real kit's WebGL2 refraction and spring-driven lens deformation (here: blur, saturation, rim light and specular layers), SVG displacement refraction, and real data or MCP updates (the motions replay from the small controls and the composer).
