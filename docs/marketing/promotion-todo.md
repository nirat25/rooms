# Rooms: promotion track

Ordered checklist, 10 Dec 2026. Linked from `docs/rooms-plan.md` as the promotion track. Related: `positioning.md`, `copy.md`, `social.md`.

- **OWNER:** needs the owner (accounts, posting, domain, money, sign-off).
- **AGENT:** an agent can do it; the owner reviews.
- Agents never push, never post, never spend money, and never mark a `[HUMAN]` result as done.
- This track does not change the plan's gate. The gate decides whether Rooms grows (plan §6 M3). Promotion to strangers should follow a passed M2 use week and an owner "go"; the owner may choose a small private launch earlier.

## A. Decide first

1. **OWNER: Promotion go-ahead and scope.** Choose: private (friends and a few teams), or public launch (HN, Product Hunt). *Done:* the choice is written in the plan's decision log.
2. **OWNER: Price stance.** Not decided. Choose one line for launch day: "free while we test", or "pricing not set". *Done:* one sentence the copy can use.
3. **OWNER: Hosting decision H-1** (plan §7 side track). The privacy answer and the data location claim depend on it. *Done:* hosting named; privacy note can say where data lives.

## B. Make the product ready to try

4. **OWNER: Real-app connection checks after deploy** (plan R3-T5, M1 exit item 4). Connect Claude, ChatGPT, Cursor, Claude Code, Codex and Gemini CLI with your own accounts, using the Connect page. *Done:* each app recorded as working or not, with date and app version. The site and videos list only apps that worked. (Not verified by any agent; the scripted client does not count.)
5. **OWNER: Domain and repository rename** (plan §2, R7). Buy or pick the domain; rename the GitHub repository; set `NEXTAUTH_URL`; re-run the connection checks, because the sign-in address changes. *Done:* the Connect page shows the new address; old address redirects or is retired.
6. **AGENT: Old-name sweep after the rename.** Run the old-name check from `CLAUDE.md`. *Done:* prints nothing.
7. **OWNER: Open sign-up or invites.** Today sign-up can be limited by `ROOMS_ALLOWED_EMAILS`. Decide: allowlist (request access) or open. *Done:* the landing button text matches (copy.md: "Request access" or "Create a team").
8. **AGENT: Public demo room.** A read-only read link to a sample room with invented sample items, clearly labelled as sample (needed for Show HN). *Done:* a link opens without sign-in; no real data; labelled "sample".

## C. Assets

9. **AGENT: Product site.** Build the landing page from `copy.md` (use `flagship-site-director` or the owner's design skills; the plan names it in R7). Hero uses a real screenshot. *Done:* page live on staging; every sentence checked against the truth table; mobile and keyboard pass; design-critic review.
10. **OWNER: Review and sign off site copy.** *Done:* written "yes", or edits.
11. **AGENT: Demo team and sample data.** Make a demo team with 3 rooms (including one people-only) and invented members and items, so screenshots and videos show real UI. *Done:* seed script or documented steps; no real names, emails or secrets.
12. **OWNER: Help videos** (one per app connection, one per room feature, under a minute, captions). The team is making them. Record real-app clips only after step 4. *Done:* files exported at 16:9 and 9:16; every clip passes the "no claim beyond the truth table" check.
13. **AGENT: Cuts per channel** from `social.md` (Shorts, reels, GIFs, LinkedIn video, 2-minute demo). *Done:* files named by channel and app; captions burned in.
14. **AGENT: Screenshots and gallery images** for Product Hunt and the site, from the demo team. *Done:* 5 images at the sizes the destination asks (check on the day).

## D. Foundations

15. **OWNER: Open-source readiness** (plan R7: MIT, README, CONTRIBUTING, SECURITY). Only if the owner confirms open source at launch. The README says "MIT planned" and there is no LICENSE file. *Done:* decision recorded. If yes, step 16.
16. **AGENT: Open-source files.** Add LICENSE (MIT, owner's name), CONTRIBUTING, SECURITY; update the README status; check for secrets in git history and in docs. *Done:* a clean-clone build passes; secrets scan clean; owner approves the license text before any public repo.
17. **AGENT: Draft privacy note and terms.** Plain language; say what is stored (account email, items, tokens hashed), what is not (no read tracking), where data lives (after step 3), who can read it (members; read-link holders), how to delete. Terms: early software, no warranty. *Done:* two drafts in `docs/`.
18. **OWNER: Legal review and publish** privacy note and terms. An agent draft is not legal advice. *Done:* published on the site; linked in the footer and sign-up page.
19. **OWNER: Analytics.** Pick a privacy-light tool for site visits (owner chooses and creates the account). The product itself must not track presence or reads (plan §3); site analytics must not conflict with the privacy note. *Done:* visits, sign-up requests and teams created are visible to the owner; the privacy note mentions the tool.
20. **AGENT: Install the analytics snippet and event names** on the site only after step 19. *Done:* events fire in a test; no personal data in URLs.
21. **OWNER: Feedback channel.** One address or form that reaches the owner (email alias, a form, or a Discord). *Done:* link in the site footer, the Connect page and every post; owner answers within a day during launch weeks.
22. **AGENT: Feedback log.** A simple file of feedback by theme, to update during launch. *Done:* template in `docs/marketing/`.

## E. Accounts (owner only)

23. **OWNER: Create accounts** for LinkedIn page or profile use, X, YouTube, Instagram, TikTok, Product Hunt, Hacker News (an account with some history is better than a new one), Reddit, and the community Slack and Discord groups. Agents never create accounts. *Done:* logins in the owner's password manager.
24. **OWNER: Read each Reddit community's rules** (r/mcp, r/ClaudeAI, r/cursor, r/ChatGPTCoding, r/SideProject). The agent could not read them on 10 Dec 2026. *Done:* each community marked allowed, needs mod approval, or skip.

## F. Launch readiness gate (day 1 can start)

25. **OWNER: Check the gate.** Steps 4, 5, 7, 9, 10, 12, 17 to 21 done; a person can try the product without help (Show HN needs this). *Done:* owner says "go" and names day 1.

## G. Launch calendar steps (see `social.md`)

26. **OWNER: Day 1.** Publish the site, post LinkedIn and X, email friends, publish the demo. *Done:* links recorded in the feedback log.
27. **OWNER: Day 2, Show HN** and stay for the comments. *Done:* posted; every comment answered.
28. **OWNER: Days 3 to 7, Shorts, reels, Reddit (one community at a time), second LinkedIn and X posts.** *Done:* each post logged with its link.
29. **AGENT: Days 6 to 7, fix the top reported problems** and add reported failures as tests. *Done:* fixes merged locally and listed for the owner's deploy decision.
30. **OWNER: Day 8, Product Hunt.** *Done:* listing live; maker comment posted.
31. **OWNER: Days 9 to 13, remaining Reddit, newsletter pitches, community groups, remaining Shorts.** *Done:* logged.
32. **OWNER and AGENT: Day 14 review.** Agent compiles counts and themes; owner decides what to repeat. Never invent or round results up. *Done:* a one-page review in `docs/marketing/`.

## Notes

- Spending money (paid newsletter slots, ads, domain, tools) is always an owner decision. No ad plan is included.
- If a real-app check fails, update `copy.md` and the site before launch: remove the app from the lists or add its limit.
- Planned features (Ask with citations, check dates, board inside chats, Docker image, open source) stay labelled "planned" until shipped.
