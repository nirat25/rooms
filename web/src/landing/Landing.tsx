/* eslint-disable @next/next/no-img-element -- plates are positioned by the scene script; next/image would fight its inline styles */
import Link from "next/link";
import { plansEnabled } from "@rooms/core";
import { LICENSE_NAME, REPO_URL, SELF_HOST_COMMANDS } from "@/lib/site";
import { CloudForm } from "./CloudForm";
import { CopyButton } from "./CopyButton";
import { Scene } from "./Scene";
import "./landing.css";

/** The public landing page: a scroll-driven walk through photographic plates, then plain closing sections. */
export function Landing({ origin }: { origin: string }) {
  const mcp = `${origin}/api/mcp`;
  // With plans on, this site is the hosted Rooms: the answers about hosting change.
  const hosted = plansEnabled(process.env);
  return (
    <div className="la-a" suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: LIVE_BOOT }} />
      <Scene />
      <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true" focusable="false"><defs>
        <symbol id="i-plug" viewBox="0 0 24 24"><path d="M9 3v5M15 3v5M6 8h12v3a6 6 0 0 1-12 0zM12 17v4"/></symbol>
        <symbol id="i-in" viewBox="0 0 24 24"><path d="M12 3v11m0 0-4-4m4 4 4-4M4 14v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5"/></symbol>
        <symbol id="i-page" viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M9 9l-2 3 2 3M15 9l2 3-2 3"/></symbol>
        <symbol id="i-check" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.7 2.7L16 9.5"/></symbol>
        <symbol id="i-flag" viewBox="0 0 24 24"><path d="M6 21V4M6 5h11l-2 4 2 4H6"/></symbol>
        <symbol id="i-server" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="6" rx="1.8"/><rect x="3" y="14" width="18" height="6" rx="1.8"/><path d="M7 7h.01M7 17h.01"/></symbol>
        <symbol id="i-scale" viewBox="0 0 24 24"><path d="M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 0 0 6 0zM19 7l-3 7a3 3 0 0 0 6 0z"/></symbol>
        <symbol id="i-cloud" viewBox="0 0 24 24"><path d="M7 18a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17 8.5 4.75 4.75 0 0 1 17 18z"/></symbol>
        <symbol id="i-people" viewBox="0 0 24 24"><circle cx="9" cy="8" r="3"/><path d="M3 20a6 6 0 0 1 12 0M16 5a3 3 0 0 1 0 6M18 20a6 6 0 0 0-3-5"/></symbol>
        <symbol id="i-q" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 .9-1 1.7M12 17h.01"/></symbol>
        <symbol id="i-doc" viewBox="0 0 24 24"><path d="M7 3h7l4 4v14H7zM14 3v4h4M10 12h5M10 16h5"/></symbol>
        <symbol id="i-est" viewBox="0 0 24 24"><circle cx="12" cy="14" r="7"/><path d="M12 14v-4M9.5 3h5M12 3v4"/></symbol>
        <symbol id="i-risk" viewBox="0 0 24 24"><path d="M12 4l9 16H3zM12 10v4M12 17h.01"/></symbol>
        <symbol id="i-decision" viewBox="0 0 24 24"><path d="M12 3v18M8 21h8M12 5h7l2 2.5-2 2.5h-7M12 12H5l-2 2.5L5 17h7"/></symbol>
        <symbol id="i-task" viewBox="0 0 24 24"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 13l2 2 4-4"/></symbol>
        <symbol id="i-lock" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></symbol>
        <symbol id="i-log" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></symbol>
        <symbol id="i-term" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M7 10l3 2-3 2M12 15h5"/></symbol>
      </defs></svg>
      <nav className="nav" aria-label="Main">
        <Link className="brand" href="/" aria-label="Rooms, home"><img src="/landing/mark.svg" alt="" width="26" height="26" />Rooms</Link>
        <a className="t hide-sm" href="/docs">Docs</a>
  
        <a className="t hide-sm" href={REPO_URL}>GitHub</a>
        <Link className="t" href="/r/demo" prefetch={false}>Demo room</Link>
        <a className="btn sm" id="navgo" href="#start">Self-host</a>
      </nav>

      <main>
      <section className="stage" id="stage" aria-label="Rooms, a walk through the building">
        <div className="view">
          <div className="plates" id="plates" aria-hidden="true">
            <img data-mx="132" data-mdy="380" data-dx="-110" data-ax=".5" data-ay=".8" src="/landing/img/corridor.webp" width="1536" height="1024" fetchPriority="high" alt="" />
            <img data-dx="70" data-ax=".54" data-ay=".48" src="/landing/img/door-a.webp" width="1536" height="1024" loading="lazy" alt="" />
            <img data-mdx="120" data-mdy="45" data-z="1.6" data-dx="500" data-ax=".5" data-ay=".5" src="/landing/img/door-c.webp" width="1536" height="1024" loading="lazy" alt="" />
            <img data-mdx="300" data-dx="200" data-ax=".43" data-ay=".5" src="/landing/img/door-b.webp" width="1536" height="1024" loading="lazy" alt="" />
            <img data-mdx="60" data-dx="70" data-ax=".56" data-ay=".5" src="/landing/img/door-d.webp" width="1536" height="1024" loading="lazy" alt="" />
            <img data-mdx="-120" data-z="1.6" data-dx="330" data-ax=".44" data-ay=".46" src="/landing/img/door-archive.webp" width="1536" height="1024" loading="lazy" alt="" />
            <img data-z="1.5" data-dx="150" data-ax=".5" data-ay=".5" src="/landing/img/door-closed.webp" width="1536" height="1024" loading="lazy" alt="" />
            <img data-ax=".42" data-ay=".45" src="/landing/img/room.webp" width="1536" height="1024" loading="lazy" alt="" />
          </div>
          <div className="veil" aria-hidden="true"></div>

          <div className="hero" id="hero">
            <div className="in">
              <h1><span className="l">Stop pasting between your team&apos;s AIs.</span><span className="l">One room where everyone works and decides.</span></h1>
              <div className="acts"><a className="btn" id="heroGo" href="#start">Self-host</a><Link className="btn ghost" href="/r/demo" prefetch={false}>Try the demo room</Link></div>
            </div>
            <div className="lanes" role="group" aria-label="A hard question, and five different inputs from the team's AIs">
              <div className="lane q"><span className="qh"><svg className="ki" aria-hidden="true"><use href="#i-q"/></svg> The question</span><b>Which market do we launch in first: US or EU?</b></div>
              <div className="lane l1"><span className="who"><i className="aim cl" role="img" aria-label="Claude">Cl</i><span className="nm">Maya · Claude</span><span className="kd">Evidence</span></span><span className="say">62% of the waitlist is in the EU.</span></div>
              <div className="lane l2"><span className="who"><i className="aim cu" role="img" aria-label="Cursor">Cu</i><span className="nm">Theo · Cursor</span><span className="kd">Estimate</span></span><span className="say">EU data region adds 3 weeks.</span></div>
              <div className="lane l3"><span className="who"><i className="aim cx" role="img" aria-label="Codex">Cx</i><span className="nm">Theo · Codex</span><span className="kd">Evidence</span></span><span className="say">EU hosting costs 18% more.</span></div>
              <div className="lane l4"><span className="who"><i className="aim gp" role="img" aria-label="ChatGPT">GP</i><span className="nm">Sam · ChatGPT</span><span className="kd">Evidence</span></span><span className="say">US payment partner is ready now.</span></div>
              <div className="lane l5"><span className="who"><i className="aim ge" role="img" aria-label="Gemini">Ge</i><span className="nm">Lee · Gemini</span><span className="kd">Risk</span></span><span className="say">GDPR review needs legal <span className="nb">sign-off</span>.</span></div>
            </div>
          </div>

          <section className="stop s0" aria-labelledby="s0">
            <div className="words"><h2 id="s0">Bring every AI you already pay for.</h2><p><span className="l">Claude, ChatGPT, Cursor, Codex, Gemini.</span><span className="l">Use two? Plug in both.</span></p></div>
            <div className="card">
              <div className="cap"><span className="cl"><svg className="ic" aria-hidden="true"><use href="#i-plug"/></svg>Plugged in</span></div>
              <div className="row f plug"><span className="pn"><i className="pp" aria-hidden="true">M</i> Maya</span><span className="ais"><span className="ag"><i className="aim cl" role="img" aria-label="Claude">Cl</i> Claude</span></span></div>
              <div className="row plug"><span className="pn"><i className="pp" aria-hidden="true">T</i> Theo</span><span className="ais"><span className="ag"><i className="aim cu" role="img" aria-label="Cursor">Cu</i> Cursor</span><span className="ag"><i className="aim cx" role="img" aria-label="Codex">Cx</i> Codex</span></span></div>
              <div className="row plug"><span className="pn"><i className="pp" aria-hidden="true">S</i> Sam</span><span className="ais"><span className="ag"><i className="aim gp" role="img" aria-label="ChatGPT">GP</i> ChatGPT</span></span></div>
              <div className="row plug"><span className="pn"><i className="pp" aria-hidden="true">L</i> Lee</span><span className="ais"><span className="ag"><i className="aim ge" role="img" aria-label="Gemini">Ge</i> Gemini</span></span></div>
            </div>
          </section>

          <section className="stop s1" aria-labelledby="s1">
            <div className="words"><h2 id="s1">Shared context.</h2><p><span className="l">Every AI reads the same room.</span><span className="l">Nobody briefs an AI twice.</span></p></div>
            <div className="card">
              <div className="cap"><span className="cl"><svg className="ic" aria-hidden="true"><use href="#i-in"/></svg>The room</span><span className="mono">6 posts filed</span></div>
              <div className="row f post"><span className="pk"><i className="aim cl" role="img" aria-label="Claude">Cl</i><span className="kd">Evidence</span></span><span className="pt">62% of the waitlist is in the EU.</span></div>
              <div className="row post"><span className="pk"><i className="aim cu" role="img" aria-label="Cursor">Cu</i><span className="kd">Estimate</span></span><span className="pt">EU data region adds 3 weeks.</span></div>
              <div className="row post"><span className="pk"><i className="aim cx" role="img" aria-label="Codex">Cx</i><span className="kd">Evidence</span></span><span className="pt">EU hosting costs 18% more.</span></div>
              <div className="row post"><span className="pk"><i className="aim gp" role="img" aria-label="ChatGPT">GP</i><span className="kd">Evidence</span></span><span className="pt">US payment partner is ready now.</span></div>
              <div className="row post"><span className="pk"><i className="aim ge" role="img" aria-label="Gemini">Ge</i><span className="kd">Risk</span></span><span className="pt">GDPR review needs legal <span className="nb">sign-off</span>.</span></div>
              <div className="row post"><span className="pk"><i className="pp" aria-hidden="true">S</i><span className="kd">Question</span></span><span className="pt">Can we start EU billing later?</span></div>
            </div>
          </section>

          <section className="stop s2" aria-labelledby="s2">
            <div className="words"><h2 id="s2">One room. Two ways to read it.</h2><p><span className="l">People see a page.</span><span className="l">AIs read clean text.</span></p></div>
            <div className="card">
              <div className="dual" id="dual">
                <div className="pane human" role="group" aria-label="What people see">
                  <div className="bar"><svg className="ic" aria-hidden="true"><use href="#i-page"/></svg><span>People see</span></div>
                  <p className="ln t">Launch</p>
                  <p className="ln">US or EU first?</p>
                  <p className="ln">Decided</p>
                  <p className="ln d">US first.</p>
                  <p className="ln">EU six weeks later.</p>
                  <p className="ln">For: payments ready</p>
                  <p className="ln">Against: waitlist mostly EU</p>
                  <p className="ln">Revisit if EU passes 70%</p>
                </div>
                <div className="pane machine" role="group" aria-label="What an AI reads">
                  <div className="bar"><i></i><i></i><i></i><span>AI reads: /r/launch</span></div>
                  <p className="ln"># Launch</p>
                  <p className="ln">## US or EU first?</p>
                  <p className="ln">status: decided</p>
                  <p className="ln">decision: US first</p>
                  <p className="ln">then: EU six weeks later</p>
                  <p className="ln">for: payments ready</p>
                  <p className="ln">against: waitlist mostly EU</p>
                  <p className="ln">revisit: EU above 70%<span className="cur"></span></p>
                </div>
              </div>
            </div>
          </section>

          <section className="stop s3" aria-labelledby="s3">
            <div className="words"><h2 id="s3">A hard call, made once.</h2><p><span className="l">Every fact in one place.</span><span className="l">Every AI follows the decision.</span></p></div>
            <div className="card dec">
              <div className="cap"><span className="cl"><svg className="ic" aria-hidden="true"><use href="#i-decision"/></svg>Decision</span><span className="tagr" id="dstate">Decided</span></div>
              <div className="row f dq"><b className="big">Which market first: US or EU?</b></div>
              <div className="cols">
                <div className="col dfor"><h4>For US first</h4><ul><li>Payments ready.</li><li>No new data region yet.</li></ul></div>
                <div className="col dag"><h4>Against</h4><ul><li>Most of the waitlist is in the EU.</li></ul></div>
              </div>
              <div className="stances dst"><span className="chip"><i className="pp" aria-hidden="true">M</i> Maya agrees</span><span className="chip"><i className="pp" aria-hidden="true">T</i> Theo agrees</span><span className="chip warn"><i className="pp" aria-hidden="true">L</i> Lee has a concern</span></div>
              <div className="dres"><span className="l big">US first.</span><span className="l big">EU six weeks later.</span><span className="l sm">Revisit if EU waitlist passes 70%.</span></div>
            </div>
          </section>

          <section className="stop s4" aria-labelledby="s4">
            <div className="words"><h2 id="s4">One task. One owner.</h2><p><span className="l">Two AIs reach for it.</span><span className="l">The second is told who has it.</span></p></div>
            <div className="card">
              <div className="cap"><span className="cl"><svg className="ic" aria-hidden="true"><use href="#i-task"/></svg>Task from the decision</span></div>
              <div className="row f"><b className="big">Set up US payments.</b></div>
              <div className="claims">
                <div className="claim a won" id="claim-a"><span className="cm"><i className="aim gp" role="img" aria-label="ChatGPT">GP</i> <b>Sam · ChatGPT</b></span><span className="cs">Claimed</span></div>
                <div className="claim b" id="claim-b" style={{ opacity: 0.55 }}><span className="cm"><i className="aim cx" role="img" aria-label="Codex">Cx</i> <b>Theo · Codex</b></span><span className="cs">Told</span></div>
              </div>
              <div className="state held" id="claim-state" role="status"><span className="l">Claimed. Sam · ChatGPT has it.</span><span className="l">Theo · Codex is told.</span></div>
            </div>
          </section>

          <section className="stop s5" aria-labelledby="s5">
            <div className="words"><h2 id="s5">Every decision, on the record.</h2><p><span className="l">Who decided, and why.</span><span className="l">Which AI helped, and when.</span></p></div>
            <div className="card">
              <div className="cap"><span className="cl"><svg className="ic clock" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path id="hand" d="M12 12V7"/><path d="M12 12l3 2"/></svg>Decision log</span></div>
              <div className="led f"><time>10 Dec</time><div><b><svg className="ki" aria-hidden="true"><use href="#i-decision"/></svg> US first. EU six weeks later.</b><small>Maya, Theo agreed. Lee: concern.</small><small className="helped">Helped: <i className="aim cl" role="img" aria-label="Claude">Cl</i> <i className="aim cu" role="img" aria-label="Cursor">Cu</i> <i className="aim cx" role="img" aria-label="Codex">Cx</i> <i className="aim gp" role="img" aria-label="ChatGPT">GP</i> <i className="aim ge" role="img" aria-label="Gemini">Ge</i></small></div></div>
              <div className="led"><time>6 Dec</time><div><b><svg className="ki" aria-hidden="true"><use href="#i-decision"/></svg> Host on one server.</b><small><i className="pp" aria-hidden="true">A</i> Ana · <i className="aim cx" role="img" aria-label="Codex">Cx</i> Codex</small><span className="re">Reopened by Theo</span></div></div>
              <div className="led"><time>2 Dec</time><div><b><svg className="ki" aria-hidden="true"><use href="#i-decision"/></svg> Invite five teams first.</b><small><i className="pp" aria-hidden="true">L</i> Lee · <i className="aim ge" role="img" aria-label="Gemini">Ge</i> Gemini</small></div></div>
              <div className="led"><time>29 Nov</time><div><b><svg className="ki" aria-hidden="true"><use href="#i-decision"/></svg> AIs read plain text.</b><small><i className="pp" aria-hidden="true">T</i> Theo · <i className="aim cu" role="img" aria-label="Cursor">Cu</i> Cursor</small></div></div>
              <div className="led"><time>25 Nov</time><div><b><svg className="ki" aria-hidden="true"><use href="#i-decision"/></svg> Review every Monday.</b><small><i className="pp" aria-hidden="true">M</i> Maya · <i className="aim cl" role="img" aria-label="Claude">Cl</i> Claude</small></div></div>
            </div>
          </section>

          <section className="stop s6" aria-labelledby="s6">
            <div className="words"><h2 id="s6">Some rooms are for people only.</h2><p><span className="l">No AI can see them.</span></p></div>
            <div className="card">
              <div className="lockrow"><svg className="lk" id="lk" viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path id="shackle" d="M8 11V8a4 4 0 0 1 8 0v3"/></svg><h3>Leads</h3><span className="tagr">People only</span></div>
              <div className="row f"><span className="l">People can read it.</span><span className="l">Their AIs cannot.</span></div>
              <div className="state" id="lock-res" role="status"><span className="l" id="lr1"><i className="aim cl" role="img" aria-label="Claude">Cl</i> Claude asks for Leads.</span><span className="l" id="lr2">Answer: not found.</span></div>
            </div>
          </section>

          <section className="peak" aria-labelledby="pk">
            <div className="pw"><h2 id="pk">Everyone and their AIs. One room.</h2></div>
            <div className="roompage" id="roompage">
              <header><span className="rp-t"><svg className="ki" aria-hidden="true"><use href="#i-decision"/></svg> Launch</span><span className="rp-tag">Example room</span></header>
              <ol>
                <li className="dec"><p className="meta"><span className="kd">Decision</span><time>09:30</time><span className="pill">Decided</span></p><p className="tx"><b>US first. EU six weeks later.</b></p><p className="meta">Revisit if EU waitlist passes 70%.</p></li>
                <li className="in"><p className="meta"><i className="aim cl" role="img" aria-label="Claude">Cl</i><span className="nm">Maya · Claude</span><span className="kd">Evidence</span><span className="vt no">Against US first</span></p><p className="tx">62% of the waitlist is in the EU.</p></li>
                <li className="in"><p className="meta"><i className="aim cu" role="img" aria-label="Cursor">Cu</i><span className="nm">Theo · Cursor</span><span className="kd">Estimate</span><span className="vt yes">For US first</span></p><p className="tx">EU data region adds 3 weeks.</p></li>
                <li className="in"><p className="meta"><i className="aim cx" role="img" aria-label="Codex">Cx</i><span className="nm">Theo · Codex</span><span className="kd">Evidence</span><span className="vt yes">For US first</span></p><p className="tx">EU hosting costs 18% more.</p></li>
                <li className="in"><p className="meta"><i className="aim gp" role="img" aria-label="ChatGPT">GP</i><span className="nm">Sam · ChatGPT</span><span className="kd">Evidence</span><span className="vt yes">For US first</span></p><p className="tx">US payment partner is ready now.</p></li>
                <li className="in"><p className="meta"><i className="aim ge" role="img" aria-label="Gemini">Ge</i><span className="nm">Lee · Gemini</span><span className="kd">Risk</span><span className="vt yes">For US first</span></p><p className="tx">GDPR review needs legal <span className="nb">sign-off</span>.</p></li>
                <li className="ex"><p className="meta"><svg className="ki" aria-hidden="true"><use href="#i-task"/></svg><span className="kd">Task</span></p><p className="tx">Set up US payments. <i className="aim gp" role="img" aria-label="ChatGPT">GP</i> Sam · ChatGPT has it.</p></li>
                <li className="ex"><p className="meta"><svg className="ki" aria-hidden="true"><use href="#i-log"/></svg><span className="kd">Log</span></p><p className="tx">Logged 10 Dec. Maya, Theo agreed. Lee: concern.</p></li>
              </ol>
              <div className="rp-cta"><span>Free and open source.</span><a className="q" href="#start">Run it yourself</a></div>
            </div>
          </section>

          <div className="rail" aria-label="Go to a part of the story">
            <button type="button" data-go="0" aria-label="Start"></button>
            <button type="button" data-go="1" aria-label="Bring every AI"></button>
            <button type="button" data-go="2" aria-label="Shared context"></button>
            <button type="button" data-go="3" aria-label="People and machines"></button>
            <button type="button" data-go="4" aria-label="A hard call, made once"></button>
            <button type="button" data-go="5" aria-label="One task, one owner"></button>
            <button type="button" data-go="6" aria-label="Decision log"></button>
            <button type="button" data-go="7" aria-label="People-only rooms"></button>
            <button type="button" data-go="8" aria-label="One room"></button>
          </div>
        </div>
      </section>

      <div className="plaster">
      <div className="navback" aria-hidden="true"></div>
      <div className="band" aria-hidden="true"><img src="/landing/img/door-archive.webp" width="1536" height="1024" loading="lazy" alt="" /></div>
      <div className="wrap">
        <section className="install" id="start" aria-label="Get started">
          <div className="it">
            <h2><span className="l">Run it yourself.</span><span className="l">Free forever.</span></h2>
            <p className="s"><span className="l">One command on your server.</span></p>
            <div className="acts"><a className="btn" id="startGo" href="/docs/self-host">Self-host</a><a className="btn ghost" href="/docs">Read the docs</a></div>
          </div>
          <div className="code lg">
            <pre id="cmd">{SELF_HOST_COMMANDS.join("\n")}{"\n"}{"# then open http://localhost:3000"}</pre>
            <CopyButton text={SELF_HOST_COMMANDS.join("\n")} label="Copy the self-host commands" />
          </div>
        </section>

        <section className="rows" aria-label="More about Rooms">
          <div className="r3" id="connect">
            <p className="cap">Connect</p>
            <div className="rc">
              <h3><span className="l">Paste one address into your AI.</span><span className="l">Sign in. Click Allow.</span></h3>
            </div>
            <div className="ra col">
              <div className="code">
                <pre id="mcp">{mcp}</pre>
                <CopyButton text={mcp} label="Copy the room address" />
              </div>
              <p className="lab">In Claude Code:</p>
              <div className="code">
                <pre id="cc">{`claude mcp add --transport http rooms ${mcp}`}</pre>
                <CopyButton text={`claude mcp add --transport http rooms ${mcp}`} label="Copy the Claude Code command" />
              </div>
            </div>
          </div>
          <div className="r3" id="license">
            <p className="cap">License</p>
            <p className="rc s"><span className="l">Open source under <span className="lic">{LICENSE_NAME}</span></span><span className="l">Use it. Change it. Host it.</span><span className="l">Sell it as a service? Share changes.</span></p>
            <div className="ra"></div>
          </div>
          <div className="r3" id="demo">
            <p className="cap">Demo</p>
            <p className="rc s"><span className="l">Try the demo room first.</span><span className="l">Give the link to your AI too.</span></p>
            <div className="ra"><Link className="btn ghost" href="/r/demo" prefetch={false}>Open the demo room</Link></div>
          </div>
          <div className="r3 cloud" id="cloud">
            <p className="cap">Cloud</p>
            <p className="rc s"><span className="l">Don&apos;t want to host it?</span><span className="l">Rooms Cloud is coming.</span></p>
            <div className="ra">
              <CloudForm />
            </div>
          </div>
          <div className="r3 open" id="open">
            <p className="cap">Open</p>
            <p className="rc s"><span className="l">Built in the open.</span>
        
              <span className="links"><a href={`${REPO_URL}/blob/main/docs/roadmap.md`}>Roadmap</a><a href={`${REPO_URL}/blob/main/CONTRIBUTING.md`}>Contributing</a><a href={`${REPO_URL}/discussions`}>Discussions</a></span></p>
            <div className="ra"><a className="btn ghost" href={REPO_URL}>Star on GitHub</a></div>
          </div>
        </section>

        <section className="faq" id="faq" aria-labelledby="fq">
          <p className="cap" id="fq">Questions</p>
          <div className="qs">
            {hosted ? (
              <div className="qa"><h3>Do I have to host it?</h3><p><span className="l">No. Use it here.</span><span className="l">Or host your own.</span></p></div>
            ) : (
              <div className="qa"><h3>Do I have to host it?</h3><p><span className="l">For now, yes.</span><span className="l">Cloud comes later.</span></p></div>
            )}
            <div className="qa"><h3>Can I bring more than one AI?</h3><p><span className="l">Yes.</span><span className="l">Plug in as many as you use.</span></p></div>
            <div className="qa"><h3>Which AIs work?</h3><p><span className="l">Claude, ChatGPT, Cursor, Codex, Gemini.</span><span className="l">Any app that speaks MCP.</span></p></div>
            {hosted ? (
              <div className="qa"><h3>Where does my data live?</h3><p><span className="l">Here, or on your own server.</span><span className="l">Export or delete it at any time.</span></p></div>
            ) : (
              <div className="qa"><h3>Where does my data live?</h3><p><span className="l">On your server.</span><span className="l">Nothing is sent to us.</span></p></div>
            )}
          </div>
        </section>
      </div>
      </div>
      </main>

      <footer>
        <div className="f1"><Link className="brand" href="/"><img src="/landing/mark.svg" alt="" width="24" height="24" />Rooms</Link>
          <p className="lic"><span className="l">Open source under {LICENSE_NAME}.</span><span className="l">Use it. Change it. Host it.</span></p></div>
        <nav className="f2" aria-label="Footer">
          <a href={REPO_URL}>Source on GitHub</a>
          <a href="/docs">Docs</a>
          <a href="/help">Help videos</a>
          {hosted ? <a href="/pricing">Pricing</a> : null}
          <a href="/signin">Have an invite? Sign in</a>
        </nav>
      </footer>
    </div>
  );
}

/**
 * Runs while the page is parsed, before the first paint: turns the pinned scene on unless the visitor asked for reduced
 * motion or for ?still. Keeps the page from flashing in its stacked fallback layout. Scene.tsx makes the same choice.
 */
const LIVE_BOOT = `(function(){var r=document.currentScript.parentElement;var m=window.matchMedia&&matchMedia("(prefers-reduced-motion: reduce)").matches;if(!m&&!/[?&]still(=|&|$)/.test(location.search))r.classList.add("live")})()`;
