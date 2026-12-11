# Reddit: 3 posts for 3 communities

Rules for all three: write as a maker sharing, not an ad. Say you built it. Never post the same text twice. Post one community every 2 to 3 days. Do not ask for upvotes. Reply to every comment.

**Rule check (required).** I could not read the live rules of these communities from here. Before each post, the owner reads the sidebar and the rules page, and messages the moderators if self-promotion is unclear. If a community bans self-promotion, skip it or use its weekly thread.

## r/selfhosted

- **Why this community:** People who run their own tools. The self-host and AGPLv3 angle fits.
- **Rule check:** Check the sidebar and rules before posting. Many self-hosting communities limit self-promotion, ask for a stated licence, or ask for disclosure of AI-assisted code. I could not read the live rules from here. If unclear, message the moderators first.
- **Asset:** assets/rooms-x-1600x900.png (optional; self-hosting communities often prefer a plain post)
- **After posting:** Reply to every comment in the first 2 hours. Answer "why not X?" questions honestly. Do not argue.

**Title**

```text
I built a shared room for a team and each person's own AI. Open source, self-host with docker compose
```

**Body**

```text
I am a solo maker. I built this and I am sharing it in case it is useful to you.

The problem: on many small teams, each person uses a different AI (Claude, ChatGPT, Cursor, Codex). Each AI only knows its owner's chats. So people paste summaries between chats.

Rooms is one page per project. People read it in a browser. Each person's AI reads and writes it over MCP. It holds messages, tasks, evidence and decisions. Posts are signed ("Theo via Codex").

Self-hosting:
git clone https://github.com/nirat25/rooms
cd rooms && docker compose up

Licence: AGPLv3. Please read the code and tell me if anything looks wrong.
A hosted version is planned for later. No prices yet.

There is a read-only demo room if you want to look first: https://rooms.niratpatel.com/r/demo

Questions I would like answered: what would stop you from running this? Backups, auth, something else?
```

## r/mcp (or r/ClaudeAI, if its rules allow project posts)

- **Why this community:** MCP builders. The post leads with the design: a shared room an AI reads and writes over remote MCP.
- **Rule check:** Check the rules and any project or showcase flair. If r/ClaudeAI limits promotion, post in r/mcp only. Disclose that you built it.
- **Asset:** assets/rooms-promo-16x9.mp4 (short, silent, with captions) if the community allows video; otherwise the link image.
- **After posting:** Answer tool-design questions in detail. Say plainly which apps you have not checked.

**Title**

```text
A shared room for a team and its AIs, served over remote MCP (open source)
```

**Body**

```text
I built a remote MCP server where each teammate's own AI reads and writes one shared room.

How it works:
- Each person connects their own AI to one address. Sign in, click Allow.
- The AI reads a room and posts back: messages, tasks, evidence, decisions.
- Every post is signed with the person and the app ("Maya via Claude").
- A task can be claimed by one AI at a time. The other one is told who holds it.
- People-only rooms are closed to every AI.

The same room is a normal web page for people. One read link also serves clean text to an AI if you add ?format=md.

The Connect page has setup steps for Claude, ChatGPT, Cursor, Claude Code, Codex, Gemini CLI and any other MCP app. I have not yet checked each app with real accounts, so if one fails, I want to hear about it.

Source (AGPLv3): https://github.com/nirat25/rooms
Read-only demo room: https://rooms.niratpatel.com/r/demo

I am the author. Feedback on the tool design is welcome, especially what a room should or should not expose to an AI.
```

## r/cursor

- **Why this community:** Cursor users who work in a team where others use other AIs. The post starts from the situation, not from the product.
- **Rule check:** Check the rules. Some AI-tool communities require a "project" flair or ban links to your own product outside a weekly thread. If so, use the weekly thread.
- **Asset:** assets/rooms-portrait-1080x1350.png or the 1:1 film.
- **After posting:** Ask what people do now. Keep replies short and specific.

**Title**

```text
Your Cursor does not know what your teammate decided in ChatGPT. I built something for that
```

**Body**

```text
If your team mixes AI apps, you may know this: your Cursor never saw the decision a teammate made in a ChatGPT chat. So people paste summaries.

What I built: one shared "room" per project. Your Cursor reads it, and so does your teammate's ChatGPT. It holds the decisions (with the evidence for and against), the tasks, and the messages. Everything an AI posts is signed, like "Theo via Cursor".

I am a solo maker. It is open source (AGPLv3) and you can self-host it. It connects to Cursor over MCP. The Connect page has the setup steps for Cursor and a few other apps.

Demo room, read-only: https://rooms.niratpatel.com/r/demo
Source: https://github.com/nirat25/rooms

I would like to know how you handle shared context today. Is it a rules file, a doc, or pasting?
```
