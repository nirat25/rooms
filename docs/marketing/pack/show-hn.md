# Show HN

## Title (68 characters, limit 80)

```text
Show HN: Rooms – one shared room for a team and each person's own AI
```

Alternative: `Show HN: Rooms – open-source shared context for teams that use different AIs`

## URL to submit

https://github.com/nirat25/rooms

## First comment from the maker (post it yourself right after submitting)

```text
Hi HN, I am the author (a solo maker).

The problem: on many small teams, each person uses a different AI (Claude, ChatGPT, Cursor, Codex). Each AI only knows its owner's chats. A decision made in one chat never reaches the others, so people end up pasting summaries between them.

Rooms is one page per project. People read it as a normal web page. Each person's own AI reads and writes the same content over MCP. A room holds messages, tasks, evidence and decisions. A decision keeps its options, the evidence for and against, each person's stance, and a condition to revisit it. Every post is signed with the person and the app ("Theo via Codex"). A task can be claimed by one AI at a time. People-only rooms are closed to every AI.

The read link of a room serves a page to a browser. Add ?format=md and an AI gets clean text.

It is AGPLv3. To run it:
  git clone https://github.com/nirat25/rooms
  cd rooms && docker compose up

Try it without installing anything: there is a read-only demo room at https://rooms.niratpatel.com/r/demo (no sign-in).

What is not done: I have not yet verified every AI app with real accounts. The Connect page has setup steps for Claude, ChatGPT, Cursor, Claude Code, Codex and Gemini CLI, but treat them as steps that work over MCP, not as a tested matrix. A hosted version is planned for later and has no price.

I would like feedback on two things: what a room should never expose to an AI, and what would stop you from running this for your team.
```

## Notes
- Post the repo as the URL (or the live site). Put the demo link in the comment.
- Post on a weekday morning US Eastern time. Stay online for the first 2 hours to answer.
- Do not ask for upvotes, by any channel. HN penalises it.
- Do not post this before the owner has connected each AI with real accounts and the demo room loads.
