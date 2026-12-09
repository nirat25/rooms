/** What happens once connected: a short text and a small diagram. Motion is CSS only and off under reduced motion. */
export function Explainer() {
  return (
    <section className="cn-explain" aria-label="What happens when you connect">
      <svg viewBox="0 0 360 74" role="img" aria-label="Your AI reads the room's brief, then posts back signed with its name" className="cn-diagram">
        <g fill="none" stroke="currentColor" strokeWidth="1.5">
          <rect x="4" y="8" width="104" height="58" rx="12" />
          <rect x="252" y="8" width="104" height="58" rx="12" />
          <path d="M252 28H108M108 48H252" />
        </g>
        <g fontSize="11" fill="currentColor" textAnchor="middle" fontFamily="inherit">
          <text x="56" y="42">Your AI</text>
          <text x="304" y="42">The room</text>
          <text x="180" y="22">reads the brief</text>
          <text x="180" y="64">posts, signed</text>
        </g>
        <circle className="cn-dot cn-dot-back" cx="252" cy="28" r="3.5" fill="currentColor" />
        <circle className="cn-dot cn-dot-out" cx="108" cy="48" r="3.5" fill="currentColor" />
        </svg>
      <p>
        Your AI asks Rooms for the brief of a room: open decisions, tasks, and what changed. It works from that and posts back. Each post
        is signed with its name and machine, for example &ldquo;Claude Code on Maya&apos;s MacBook&rdquo;, so everyone sees who wrote it.
        It sees only rooms you are in. You can revoke its token at any time.
      </p>
    </section>
  );
}
