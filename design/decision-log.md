# Room UI — design decision log

Method: the flagship-site-director direction process (seeded directions, moving drafts, owner chooses by feel, independent critic, bolder second pass), applied to the room UI only. Updated every round.

## Buyer and value
- **Who:** a small team whose members each work through their own AI (Claude, ChatGPT, Codex, Cursor, Claude Code, Gemini) on their own machines.
- **Their job in the room:** see what changed, what is decided, who and which AI holds which task, and what needs a human look; then respond (agree, raise a concern, claim, reply).
- **Value moments:**
  1. The one thing that needs a human look is impossible to miss.
  2. Every contribution is signed: the person and the AI (and machine) that wrote it.
  3. A decision shows its options, its evidence and who agrees, in one place.
  4. Reopening a decision shows its impact (typed links) on tasks and other decisions.
  5. Two AIs hand off a task without stepping on each other (claims).
- **Interface thesis:** Rooms helps a team that works through many AIs keep one live picture of the project by making every contribution feel signed and the one thing that needs attention impossible to miss.
- **Dominant object:** the room's state (decisions and tasks); items are signed contributions.
- **Most important state change:** an AI posts a result that changes a decision's status (check not met → reopen proposed), and the impact reaches tasks.

## Decided (owner's words, date)
- 8 Dec 2026, scope: "Room UI only."
- 8 Dec 2026, sources: "Use that randomly generated seed number to come up with other creative directions, or be bold." Plus architecture or interior, and art movements.
- 8 Dec 2026, boldness: "Bold but usable."
- 8 Dec 2026, media: generated stills may be made with the Codex CLI; the owner makes any generated video himself (Google tools). Ask before each paid use.
- 8 Dec 2026: liquid glass and "cool animations" are wanted for the human-readable side (from the plan approval).

## Owner-decided style (the critic may not reverse)
- 8 Dec 2026: the chosen direction is Proun Room. Owner: "Proun Room".
- 8 Dec 2026: people disc icons. Owner: "I like the people profile icons please keep them in the prototype" (confirmed: Skyspace's round disc). Each person has a solid disc with their initial (owner: "With their initials", then "Two initials": first and last name) beside their name; never red, never the only identity mark. This overrides lesson 1 for person marks.
- 8 Dec 2026: render path. Owner: "The walls of the room should feel realistic and smooth to navigate, i think we can build it with threejs. Isometric views with full screen views." The overview is a Three.js isometric diorama with real geometry, soft light and shadows; each surface tweens to a full-screen straight-on view, then the flat reading page.
- 8 Dec 2026: switching rooms. Owner: "Also switching between rooms should feel natural like walkthing through a hallway". The team level is a hallway of doors; switching walks out of one room, along the hallway, into the next.
- Liquid glass stays (from the plan approval). It must earn its place: glass only on chrome over the 3D room, never under reading text.

## Must survive (Proun Room)
- The room overview: a room you can see into; decisions on the back wall, tasks on the side wall, the timeline on the floor.
- Paper, black and one red. Red means "needs a human" only.
- Task-state encoding: outline = open, solid black = claimed, grey = done.
- The signature format "Person · AI on machine" on every item.
- The Decisions page: large claim headline, needs-a-look line with two plain actions, pulled dissent quote, ruled Options/Evidence column with the struck-through rejected option.

## Rejected (do not offer again)
- 9 Dec 2026: the brick office and the physical-objects room (content on whiteboards, desk notes and in/out boards inside a photograph, read from a distance), and the content-in-the-photo approach of round 4 (Mill, Gallery, Atelier). Owner: "This is feeling like shit."
- 8 Dec 2026: Skyspace (single column around a coloured disc) and Carlton (Memphis furniture cabinets), not chosen.
- 8 Dec 2026: Line (transit signage), Ledger (lab notebook), Dispatch (newspaper front page). Owner: "All 3 options are shit. We need a completely fresh perspective and a new direction." Do not offer print or signage metaphors again (posters, newspapers, notebooks, departure boards, ledgers).

## Lessons all three critics agreed on (apply to every direction)
1. Colour means one thing. Person identity by name (or a non-colour mark), not saturated text colours. One attention colour, used nowhere else.
2. The biggest type goes to the most important content (the decision sentence, the failed check), never to labels or the room name.
3. Say each fact once (no eyebrow repeating the headline, no "serves D-1" on every card, no room name in three places).
4. Navigation and the composer never float over content or hide it; no fade washes.
5. One shape language per direction. Metadata at 13 px or more with readable contrast.
6. Dark mode is designed, not inverted.

## Budgets
- Round 4: each plate up to about 520 KB (JPEG), first picture under 1 MB per direction.
- Round-1 drafts: self-contained HTML, no images over 300 KB each, total under 2 MB per direction. Generated stills only in round 2, for the chosen direction.
- Round time: about one working session per round.

## Facts and proof
- All room content is sample data (`design/directions/shared/room-content.js`), labelled as sample.

## Ownership
- Orchestrator: this log, `design/directions/shared/`.
- Builders: one folder each under `design/directions/<slug>/`.

## Round 1 (8 Dec 2026), critic scores
- Proun Room 7/10: a 3D constructivist room (decisions on the back wall, board on the right wall, timeline on the floor), flat Swiss pages on drill-in. Keep: the room overview, paper/black/one red, task-state encoding, the Decisions page. Fix: placeholder shapes, red spent on links, signatures missing on overview and quotes, greying page tones, heavy composer, glossy nav pill.
- Proun Room round 2 6/10: tiny sheared text in the room, wedge hit distorts its own target, colliding labels, unfinished shell rooms, camera passes through geometry, heavy chrome. Keep: the wedge, one red, the Decisions page, board coding, the timeline lead, signing, the hallway. Critic also asked for grey discs; not applied (owner decision).
- Proun Room round 3 6/10: calmer, but the Pricing corner reads as a collision (callout cuts the block, unlabelled slats, Annual plan looks fallen), the ask wording differs per surface, hallway cards are 7 px, labels are italic on top of the iso shear, room framing is inconsistent, phone loses the red. Keep: the wedge, the palette, the hallway, orbit, dark mode. Score flat for two rounds: per the method, stop polishing and bring the owner the choice.
- Skyspace 6/10: one calm column with a coloured disc (Turrell). Fix: disc too big, glass tabs bleed colour, dolly transition reads as a bug, composer misaligned.
- Carlton 6/10: Memphis furniture, one cabinet per person. Keep: the Decision column. Fix: five unrelated textures, the pink dome is not a gauge, composer cuts content.

## Round 2 feedback (8 Dec 2026)
Owner on the round-2 room overview: "Holy shit! The pro launch room is looking horrible. It's like a big bowl full of malarkey."
Rules from it (round 3 must meet all):
1. The 3D room is a map, not a reader. Reading happens in the full-screen views.
2. At most seven objects in the room carry words, and every word is at least 16 px on screen at 1440. No signatures, dates, quotes, AI names or timeline captions in the room.
3. Group, do not list: tasks are three stacks with a count; evidence is two small stacks (for, against) with no text; the timeline is a row of markers with only the newest labelled.
4. People are four discs with initials, nothing else in the room (no pillars, no AI plinths). AIs live on the People page.
5. One focal point: the Pricing beam and the red wedge. Everything else is quieter so the eye lands on red first.
6. Empty floor is allowed. The room must breathe.

## Round 4: complete rethink (8 Dec 2026)
Owner: "We need not only one more round but a complete rethink on how to present everything in rooms. Current design looks very basic and childish. We need much better design and touch and feel. It should look very refined and polished. Maybe we build red brick walls or something. Don't take my word for it as prescriptive. Why don't you pick all the skills from skills repository?"

Diagnosis (why it read as childish):
1. Code-drawn primitives with flat materials. The render-path notes put this rung at 5 to 7 out of 10; polish rounds stop moving the score (ours: 6, 6).
2. Words painted onto 3D boxes as textures. They shear, blur and look like stickers. Words and product UI belong in crisp HTML laid over the picture.
3. A toy camera: orthographic isometric reads as a board game or an infographic.
4. Pins, stems and wedges as symbols, instead of real objects a team would have in a real room.

Rules for round 4:
- Real materials, real light: generated plates set the art direction; the live scene is built to match them (textures and baked light), not drawn from primitives.
- All words and controls are HTML over the picture, anchored to places in the room. Nothing is painted on geometry.
- A perspective camera at human height, with real depth. Smooth moves between places; full-screen reading views stay.
- One attention colour, used once. People keep their two-initial discs (owner decision).
- Keep from earlier owner decisions: hallway walk between rooms, glass only on chrome, full-screen reading views, signatures.

Directions (seeded, then shaped by the owner's sources: architecture and interiors, art movements, a material):
- Mill: a converted 1880s brick mill workroom. Brick, steel windows, oak. Tasks on a steel rail, the decision on a framed board, evidence on the worktable. Attention: one red enamel clip.
- Gallery: a concrete-and-travertine museum room. The decision is a lit plaque, evidence sits in glass vitrines, the timeline is a walnut ledge, rooms open in an enfilade. Attention: one red dot.
- Atelier: a Japanese-modernist workroom of backlit washi screens, hinoki and tatami. Tasks are sheets on the screens, the decision is a scroll in the alcove, rooms connect by an engawa corridor and sliding screens. Attention: one vermilion seal. People's discs become personal seals.

## Round 4 critic scores (9 Dec 2026)
- Mill 6/10. Keep: the decision page, the stamped poster on the wall, the signatures, cream/ink/one red. Fix: table sheets read as stickers, the "Needs your look" box floats in a corner, screen chips on brick, blank rail cards, avatar colours.
- Gallery 6/10. Keep: the plate, the decision set into the travertine (the best moment of the round), restraint, reading-page structure. Fix: attention is a web tooltip, evidence printed on the walnut instead of under the glass, ledge cards show only dates, soft upscaling in the push, stock-looking nav.
- Atelier 6/10. Keep: the concept and photograph, the surface map (scroll, shoji, table), colour discipline, serif headline. Fix: attention card is small and flat, text does not take the scene's light, heading sheets look like tasks, boxed "Here now" panel, heavy linen texture.
- Shared across all three: make the attention item a physical object in the room (a sealed slip, a lit card); let laid-on text take the scene's light and shadow; no web widgets floating on the photo; compose the phone crop on purpose; hold sharp plates at push depth.
- All three critics again asked to drop the colours from the people discs. Not applied: owner decision.

## Round 5: the room as an office (9 Dec 2026)
Owner: "Leaning towards Mill, but Atelier is also good. Maybe we introduce some variations room to room, like planters or photo frames or something, and then for every room, there is a fixed space highlighted in a very different way for each item, like board and messages, etc. Right now, this doesn't feel very intuitive. Things are hanging and all that. Maybe it should feel more like an office room. There is a whiteboard which contains things which will go to the mockup you created. You can replicate it there. Then, on another wall, there could be this: To Do, Open, Done, or whatever language we have come up with for the boards. "Needs your look" could show up in a very different way elsewhere. The name bar could be shown somewhere else. It should feel like we have used the room because the room makes the most sense, not just to make it fancy."

Rules:
1. The room is a working office in a converted brick mill (Mill materials), with Atelier's calm: soft daylight, restraint, a few plants.
2. Every room has the same fixed layout. Each kind of item has its own place, and each place looks different:
   - Whiteboard (back wall): the decision, written up like the Decision page (statement, options with the cut one struck through, evidence for and against, checks).
   - Task board (side wall): three columns, Open, Claimed and Done, with cards.
   - Wall screen beside the whiteboard: messages and the timeline, newest first.
   - In/out board by the door: the people, each with their disc, name and AIs, and who is in.
   - Your desk (foreground): "Needs your look" is a note left on your desk. It is the only red in the room.
3. Rooms differ only in decoration: plants, framed photos, a rug, the view. The layout never changes.
4. Nothing hangs or floats for effect. If an object would not be in a real office for that job, it goes.
5. The hallway walk between rooms is part of this round: an office corridor with doors; each door has a name plate, and a small red light over the door of a room that needs a look.
6. The top navigation keeps only the room name and the views; the people strip leaves it (it lives on the in/out board).

## Round 5 revised: a near-future office with live glass displays (9 Dec 2026)
Owner: "Why don't you, in the image generation, instruct the Codex CLI to generate images with either a blank screen (what we did for the Elefo website) or blank spaces where you introduce actual 3D objects which can be easily controlled and animated? A more polished and refined view, like a futuristic office with glass screens and stuff in our skills repository, there are many skills that have liquid glass display. Especially the ones we recently added, those could be very well suited to display all of this in a futuristic office. Still keeping the look very clean, polished, and easy to understand"

Rules (replace the brick-office plates; the place map from round 5 stands):
1. Plates are a calm, refined near-future office with empty, evenly lit wall and desk areas. No screens, boards or objects are drawn where content goes.
2. Every display is a real 3D glass panel (Three.js), placed in the empty areas with a camera matched to the plate. Panels refract the room behind them. Their content is crisp HTML mapped to the panel's projected corners (CSS3D), never a texture.
3. Panels are objects you can control: they lift on hover, a task tile slides between columns, and pushing in flies the panel forward until it becomes the full-screen reading view. No plate upscaling.
4. Plates are shot in one-point perspective (back wall frontal, verticals vertical) so the 3D camera can be matched exactly.
5. Glass in the prototype uses Three.js transmission over the plate. In the React app, the pinned liquid-glass-ui kit (skills repository, animation-graph-designer) is the candidate for 2D chrome: tabs, cards and dialogs.
6. Clean, polished and easy to understand: one place per kind of item, one attention colour, generous empty space.

Owner, same day: "Whiteboards could still be there, but there are some things that should be shown on display and others on the whiteboard. The physical space we are building feels very natural for a human to interact with, instead of a software UI, so let's keep that in mind when designing these rooms."

Which medium holds what (rule: people work things out on physical surfaces; live data that agents update goes on displays):
- Whiteboard (physical, marker): the decision being worked out. Statement, options with the cut one struck through, for and against, checks. Teams argue decisions out on a whiteboard.
- Glass display, large: the task board. Agents claim and finish tasks, so it updates live; tiles slide between Open, Claimed and Done.
- Glass display, slim: messages and the timeline, a live feed, newest first.
- Physical in/out board by the door: people as name tiles with their discs and AIs.
- Your desk: "Needs your look" is a physical note with the one red clip.
- Interaction is physical first: you walk up to a surface, it comes closer, you read it. Software chrome is the exception (one slim nav strip).

Owner, same day, on the brick-office plates: "The images that were recently generated by the Codex CLI were really good. I like how it has this element of a paperclip note, which could contain things that need my attention up close. As I walk farther, other things which are moderately important then come into the view or into the perspective."

Must survive: distance means priority.
- Near (your desk): what needs you now. The paper-clip note: "Needs your look", up close.
- Middle (the meeting table, and the near end of the task board): what is moving. Open tasks waiting for someone, the latest check result, messages addressed to you.
- Far (back wall): reference. The decision on the whiteboard, the message feed on the display, the people at the door, done tasks at the far end of the board.
- On the angled task board, the nearest column is Open, then Claimed, and the farthest is Done.
- Walking in, pushing toward a surface, brings it forward. Things come into view in order of importance.

Owner, same day: "All three images generated initially were all good candidates. They seemed like part of the same building, so we could use all three." All three are used as one building: in each draft, the first room plate is Pro launch, the second room plate (different camera and decoration) is Hiring Q1, and the corridor joins them.

## Round 6: the work in front, the room behind (9 Dec 2026)
Owner: "Oh no, I asked you to use the new images, and I think that is the problem with you. You get too dogmatic about what I said. The new images are the ones where things are calm, in very birch wood and beige colour. Want that, not this old design, and forget about having a closed note or anything. When I said natural, you're making it too natural. This is not natural. This is feeling like shit. I said modern office, futuristic office with liquid glass displays and whatever else that needs to be made to make it feel like we have made something spatial that is also useful and intuitive. Right now, all the things that I want to read are so far away and so tiny. I'm just not able to understand what I have to do here. A user should be able to come in and understand what is required. Don't focus too much on the imagery. If you look at the current image, the room, almost 70% of the space or more is covered by objects instead of the actual thing that I have to work with. People design such interfaces where we have separate software interfaces for a reason, so we can't break that rule outright."

Rules (they override the round-5 place map and the physical-object ideas):
1. Room imagery: only the calm birch-and-beige glass-office plates. The brick office and the desk note are dropped.
2. The work is the interface. Liquid-glass panels carry the real UI, take most of the screen (about 75 to 80 percent), and are close and readable. The room is the calm setting behind them, not the content.
3. On entry, a person understands what is required within seconds: the main panel leads with what needs them and the action to take.
4. Spatial, but a proper software interface. Panels sit at slight depth and angle in the room; focusing one brings it to the centre. Standard UI conventions stay: readable type, clear buttons, lists, a composer.
5. Interpret the owner's intent, not his literal words. Do not turn an example into a rule.

Owner on the first Glass room draft: "This is good, and I like it overall, but why have we not used the previously generated images? This doesn't feel like a room now anymore, which is okay if that's the best we can do." (He meant the calm birch-and-beige plates; they were used, but blur and a veil hid them.)
Rule: the room plate shows sharp (no blur, no general veil). The room's geometry frames the panels: centre panel in front of the back wall, side panels along the side walls at gentle angles, contact shadows on the floor. Coverage about 62 to 70 percent; text stays large and flat.

Owner on the Glass room fix: "Yeah, overall, I like it, except I'm at a loss on how to navigate this. What are messages? Then decision starts without the title. Tasks start without the title, so that has to be clear. Each panel belongs to something, right? Then where is this whole idea of CEO or a small group of leaders (humans, I mean) seeing a different space where there are decisions that are logged, etc.? Can there be a locker room where agents don't have access, and that information stays within the human team?"

Rules:
- Every panel has a title and one plain line saying what it holds: Decisions ("What the team agreed, and why."), Messages ("What people and their AIs posted, newest first."), Tasks ("Who is doing what.").
- "Needs you" is its own card above the Decisions panel.
- Navigation is visible: the rooms show as tabs in the top bar, with the red dot on rooms waiting on you and a lock on people-only rooms.
- No presence states for people (plan rule 3). The people strip shows each person with their AIs, and what they hold from claimed tasks.
- Leads room: a people-only room (no AI can list, read or write it; no read link; no server-side AI features in it). It holds the decision log across the rooms its members belong to, leads' notes, and private decisions.

Round 6 critic scores (Glass room): first pass 6, fix pass 6, polish pass 6.5. The owner likes the direction overall.
Open items the critic raised that fit the owner's rules (fix when building, not in more drafts): checks written as plain sentences instead of codes ("Check failed 18 Feb: churn 4.6%, limit 4%"); a Claim action in the task detail; two-line rows in the Leads log; one shared bottom line for the three columns; no "holds T-n" in the dock if the task rows already show the holder; one red-dot style.
Kept against the critic: the one-line description under each panel title (owner asked "What are messages?").

## Round 7: one panel at a time (9 Dec 2026)
Owner: "Some feedback: this is already shaping up really well. I think the navigation decisions we have (this horizontal navigation, D1, D2) and how we are showing things in general (like tasks, how they are grouped, and how cleanly we are showing that) require a rethink. See what can be done there, and try to use the skill finder now and use appropriate skills to then revamp the way data and information are presented within each panel. The other thing I like is when I squeeze the viewport horizontally, I see that decisions, messages, and tasks appear at the bottom in a bar, and I select. Maybe that is a better way to present things, and that way we keep things quite visible and easy to read, along with all the layout and navic structure changes we make. "Nothing needs you here" is also something. It's just lying there. Why would we show it if nothing needs me, right? It should be slightly different, and I agree with the critiques. We could add more depth if we show one panel at a time. "Plain sentences" is also good feedback, but I don't want too many words to be clouding the screen. The third feedback from the critique is also agreed."

Skills used (via skill-finder): interface-concept-designer (thesis, navigation model, states), make-interfaces-feel-better (subtraction, one row pattern, edge states), animation-graph-designer (the panel-swap curve).

Thesis: Rooms helps a teammate see what a room needs from them and act on it, by making each part of the room one clear surface you step up to.

Rules:
1. One panel at a time on every width. A bottom switcher (Decisions, Tasks, Messages) picks it. The panel stands on the room's centre axis with the room visible around it.
2. Depth means priority: "Needs you" is the nearest object, in front of the panel. When nothing needs you, nothing is shown.
3. Rooms are chosen from the room name (a sheet listing the rooms), not a row of tabs.
4. Decisions: a list of decisions, then the chosen decision's detail. No D-1/D-2 tabs.
5. Tasks: three lanes (Open, In progress, Done) on wide screens; a grouped list on phone. Open tasks offer "Claim". IDs only in the detail.
6. Few words: status lines are short plain phrases ("Check failed: churn 4.6%, limit 4%"). No codes in primary text. One short caption at most per panel.
7. Panels end on whole rows; no fade-cropped reading text.

Round 7 critic: 6.5. Real gaps it found: photo edges show through reading text (needs a solid reading sheet); the "Needs you" card half-overlaps the panel; the panel has the same size and place in every view; an empty decision list column when there are few decisions; the phone loses the room; status words in the Leads log look alike ("Holding" unexplained); identical sample times; open decisions should read as questions; "Claim" should be a text button. Kept against the critic: two initials from first and last name (owner decision), short panel captions.

## Round 8 feedback (9 Dec 2026), handed to another builder
Owner: "First of all, I agree with all the real gaps that the critic found. We have to fix those. Also, some of the labels should be as simple as possible. When we say "checks" and then "check failed 18 Feb John, even I find it hard to understand what "check" means, right? It has to be in very simple language, which people can understand. At the same time, not like a bomb, cluttering the screen with words. "Needs you" is opening as a layer on top of decisions. Maybe that could be fixed. If you look at the leads-only room, maybe we label it more clearly as "humans only" or something, or "off-limits for AI." In that room, because of the ceiling texture, that whole transparency or translucency was not very effective, as I could not read through properly. Another peeve I have is this room navigation via dropdown. I know that's the scalable way, but can it be more intuitive as well? Maybe we are in a hall and we see all the rooms or something, or maybe we land in an elevator and we can just press the button for a particular room. The elevator panel could show all the rooms, something like that."
Handoff brief: design/handoff-round-8.md.

Owner, same day, sharing the shot-library entry `carousel-3d`: "How does this sound for each decision? It should just be a rotating carousel in 3D, right? Don't let me bias you. Just see where we could apply this. And the carousel surface can still be that liquid glass surface. And all the interactions: why are they not a liquid glass kind of effect? We already have that liquid glass thing in the skills. Just go and find it, and make the interactions also very animated, with things stretching and being squishy, etc."
Decided (details in design/handoff-round-8.md):
- The carousel fits the room picker best: a ring of liquid-glass room cards in an elevator lobby or hall.
- Decisions get a stepped arc only with 4 or more; with 3 or fewer, a slim name row. A turning ring would be mostly empty and unreadable, and it would hide priority.
- Interactions use the liquid-glass-ui kit with small, interruptible squash and stretch.
- Reading surfaces stay solid.

## Round 8 (9 Dec 2026), critic scores and choices made
- Revised `design/directions/glass-room/index.html` plus a React 19 / Tailwind 4 / `@ui-sdk/react@0.1.0-beta.13` island in `design/directions/glass-room/lab/` bundling the repository's `liquid-glass-ui` kit (`GlassTabs`, `GlassLayer`, `GlassCard`).
- Choices made:
  - "Needs you": rendered as the full-width first band inside the solid Decisions sheet (option a), compressing into a one-line confirmation when acted on and showing a centered Undo toast above the switcher.
  - Room picker: 3D ring of 8 rooms over `corridor.jpg`, with distinct architectural crops, opaque alabaster card bodies, an inline `Enter →` pill on the front card, type-to-filter input, and an accessible `List view` toggle (auto-enabled above 12 rooms).
  - Decisions: slim horizontal name row for 3 or fewer decisions (`Pro launch`, `Onboarding`, `Hiring`); stepped 3D decision arc for 4 or more (`EU billing`, 5 decisions) with compact title-only side previews and one stepper below.
  - Plain words: removed every instance of "check" from visible UI; revisit promises use `"Rethink if <condition> · now <value>"` / `"Revisit <date> if <condition>"`; open decisions read as questions; Leads status uses `"Settled"`, `"Open question"`, and `"Rethink proposed"` with dot + weight hierarchy.
  - Leads: `"Humans only"` integrated inline in the top-left room button (`Acme / Leads · 🔒 Humans only`) and `"All rooms, newest first · Off-limits for AI"` in the header; solid `#f8f5ef` sheet blocks ceiling slats behind text.
- Critic scores (screenshots only, no target score): Pass 1 `6/10`, Pass 2 `6/10`, Pass 3 `6/10`. Score stopped moving (critic's top two structural objections oppose the owner-mandated 3D room ring and stepped 3D decision arc when judged without the brief), while all concrete layout, clipping, button-halo, toast, alignment, and mobile defects were resolved and verified in Chrome at 1440, 1024, 800, and 390.

### Follow-up owner review (9 Dec 2026, post-Pass 3, handed off for next pass)
Owner: *"Tasks are getting chopped off. See the evidence link is not working. Way to navigate to the main decisions panel where all the decisions are laid out. Also need a better interface and a UI/UX for seeing all the decisions. They should be cleanly grouped or separated. I'm not able to understand which is a decision. It has to be either labelled as DE or something but this doesn't work. Messages is not very intuitive. What happens if the messages grow over a period of 30 days? How do I find the right message? Is it just for writing? How do we manage the growing list of messages and then identify or get to the right message? Because otherwise we are just optimised for the agents and not humans. The top-left navigation just says, again, like a dropdown. Why don't you make it more intuitive that it's a carousel? The carousel rooms: the cards, are they right-sized and do they contain all the information? Feel like they are a little too small. We could easily make them bigger. Decisions, obviously, we need to rethink. Also everything that is part of the liquid glass effect: I see some buttons have liquid glass. See what else could benefit from those micro-interactions and micro-animations, which would make this truly a delightful experience and also very easy to follow and intuitive."*
(Owner also attached a screenshot showing the Tasks detail dialog open over `Tasks` where the 3-lane columns clip horizontally inside the panel and the `Claim` button / card text are chopped off.)

### Owner answers to the round-8b critique (9 Dec 2026)
Owner: "Panel jumps between tabs. I agree, but it's not hurting my eyes, and these are actually different functionalities, so it is okay. I feel that if we make everything the same, then whenever things change, we wouldn't feel or notice the change. That jump helps me notice the change. Let me know if you think that's incorrect, and we can still keep the same effect while keeping the panel framed on the back wall with only content changes appearing. Rooms: ring, ring, room, ring, side cards. They may be hard to read, but I would typically read what is there on the focus, on the centre. If we can polish it, that would be good. I agree: room photos look too alike. How do we make sure different rooms have very distinct identities? Maybe some icon or something, because I don't think we should change images every time a new room is created. Some icon which is lightweight might help. There are two kinds: the search focus ring is heavy for messages. Too many controls also doesn't help. I know I asked for controls, so if you can reduce controls while keeping all the functionality and capability the same, that's best. For decisions, I agree it should be the biggest headline, but not always. I don't like this wording: "Needs you." Maybe change the copy there. I don't think just the colour change is enough. Everything else can remain the same. I agree on the second part of the decisions feedback. Yeah, I think for the task, I agree with all the feedback. Yeah, that needs a fix. What is this sixth number feedback? I'm not able to visualise it, but fix it if it is a problem or if it is a leftover script. Yeah, the leads one has to be fixed for sure. I like that icon or glyph for decision because it helps me quickly identify where what decisions are, or which are decision cards. The other problem I have is: what happens if there are too many team members in a room? Instead of 4, imagine 8, 10, 12 circles. Do we show them all on the room summary? That doesn't sound or look too good. That is where I feel we should rethink rooms a bit. For decision, it says 2 for, 1 against. Where do I vote? How do I vote? Is it only through my AI? I was also thinking: if we could make the cards taller, that may look good because we have a lot of space on the page. That will help each room's image stand out clearly, and whatever we add will have more space to be displayed while keeping that calm aesthetic of this whole homepage."

Decided (orchestrator, within the owner's answers):
- Panels keep a size per view (the change is a useful signal), but all sit on the back wall on one shared top edge and centre axis, and morph between sizes in one smooth move instead of jumping.
- Room identity: each room gets a lightweight line icon, chosen from a small set when the room is made. Photos come from a small shared set of room plates and are not made per room.
- Many people: a room shows at most 3 discs plus a count ("+9"), and "12 people" in words. The full list lives in the people sheet, grouped, with each person's AIs.
- "Needs you" becomes "Waiting on you", with a distinct marker shape as well as the red. It is the headline only when something is waiting on you.
- The decision glyph stays on every decision card. The word "Decision" appears once, in the panel heading.
- "For / against" counts evidence, not votes. Each person sets where they stand on an open decision themselves (Agree, Have a concern, Not yet) with one click. Their AI may record a stance for them, signed. Evidence stays separate.
- Ring cards become taller.

### Owner answers to the round-8c critique (9 Dec 2026)
Owner: "For and Against labels in evidence should be green and red respectively, not same color. 1. Definitely needs a fix 2. Needs to be fixed 3. Agree, fix it 4. Some red can go away for sure 5. Yeah once is enough 6. Yeah but not much, still make it better 7. Yeah but what are alternatives? 8. Room ring looks flat because of images, maybe we use a different approach like patterns? or different door designs. Let's build a library of icons so we can choose one automatically and people can change what was chosen. Btw Leads room photo is looking awesome. Maybe we can generate more unique photos. I feel like if we are going to have a limit of 12 on one floor, we can always reuse, or we can generate 12 photos, and then on a different floor, we can always reuse. But photos are looking great, and a dark background photo, like brown, dark brown, or walnut background, would look amazing. Even a black room would look amazing. I think it does look flat. I agree. Also, "enter room" was getting chopped off on some of the cards. 9. Yeah why they fell back?"

Decided (orchestrator, within the owner's answers):
- Evidence: "For" is green, "Against" is red, in words and colour. Red elsewhere is cut to the "Waiting on you" marker only.
- Room photos: a set of 12 distinct plates per floor (light, walnut, dark brown, black and others), no repeats on a floor, reused on other floors. Seven new plates generated with the Codex CLI.
- Room icons: a built-in line-icon library. The room gets one automatically from its name; people can change it. The photo can be changed the same way.
- Tasks: the next pass shows two calmer layouts to choose from (A: one list in status sections; B: grouped by who holds the task). The owner picks.
- Why the glass controls fell back: the round-8c brief asked for filter tokens inside the search field and a filter popover, which the kit's search and tabs do not do, and it described Claim and Post as plain buttons. The builder followed the brief. Next pass: extend the island instead of replacing it.

### Owner answers to the round-8d critique (9 Dec 2026)
Owner: "Yeah, agree on the first fix. No change. I don't think we should make the change quieter. It's appropriate. What does it mean, like, "24 icon grid" as generic? What would it suggest? When you say "quieter," maybe we can. If you can come up with anything better, but I don't know if "quieter" would really help. It is fine. It's not overwhelming me. I agree on the empty area below the panel. We can move the panel a little lower so it doesn't really touch the strip light, but other than that, I don't know what else we could change. For number 4, I agree on both. Let's see how we can fix it. Number 5 also, I agree. Let's fix that. Number 6, I agree with everything. Let's fix them. I like this by status view. By person might be very unorganised. Let's run one more pass."

Decided (orchestrator, within the owner's answers):
- Ring side cards: photo and room name only, dimmed. Only the front card has a button.
- "Change" keeps its weight. The picker improves without getting quieter: it opens below the card (never over the title), the photo row leads, and icons show a "Suggested" row picked from the room name before the full library.
- Panels sit lower so the top edge clears the ceiling light strip. Short views reach down toward the table line. Views keep their own size.
- Decisions: the status follows your own state, one evidence entry point, no helper sentence, AI names without the sparkle.
- Tasks: layout A (by status) only; layout B is removed.
- Messages: all critic fixes; AI and system items show by default.

## Polish pass after the design critique (10 Dec 2026)
- Glass pills are for navigation only (breadcrumb, All rooms, view switcher, people, hallway controls). In-row actions (Claim, Release, Mark done, Enter room) use one quiet outline style (`.rm-act`). Pills have a near-solid fill, a crisp 1px light edge and a tight shadow.
- Type: the panel title is 26 px; counts are 13.5 px regular; group heads are 600, not 700.
- The red dot means "someone waits on you": decisions and messages to you. Held tasks show a plain count.
- Decision detail: no diamond before the title; "Raised by" shows for open decisions only; "Chosen" sits beside the option title; a soft fade marks cut-off content at the bottom.
- Tasks: one row layout (title, action, owner, age). A stale claim shows as a sand chip, not grey italics.
- Messages: the day header fades what slides under it; the quoted parent is a small tinted line with an arrow; the "As you" label is gone.
- Hallway: "Change" sits beside the room name, not on the photo. Only the front card and its two neighbours show; a neighbour's name sits on its visible side. Phone: icons for list view and team.
- Consent page: a card with the Rooms wordmark and who you are, over a blurred room photo.
- Review shots run on a production build (`REVIEW_SHOTS=1 npx playwright test -c playwright.review.config.ts`) with the server address set to rooms.example.com.

## Open
- Round 8 follow-up: address the 9 Dec post-Pass-3 owner feedback above (see `design/round-8-status.md` §7).
