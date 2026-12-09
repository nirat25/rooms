import { byText, type RoomView } from "@/lib/room-view";

// Wave 2: a simple, correct list, newest last. Wave 3 replaces this file with the full messages view.

export function MessagesView({ view }: { view: RoomView }) {
  // `view.other` is newest first; show newest last.
  const messages = view.other.filter((v) => v.kind === "message").slice().reverse();
  if (messages.length === 0) return <p className="rv-empty">No messages yet. Connect an AI and post the first one.</p>;
  return (
    <div className="rv">
      <ul>
        {messages.map((m) => (
          <li key={m.id} className="rv-item" data-item-ref={m.ref}>
            <p className="rv-meta">
              <strong>{byText(m.by)}</strong>
              {m.addressedTo ? <span> to {m.addressedTo}</span> : null} <span aria-hidden="true">·</span>{" "}
              <time dateTime={m.at}>{new Date(m.at).toUTCString().slice(5, 22)}</time>
            </p>
            <p className="rv-body">{m.body}</p>
          </li>
        ))}
      </ul>
    </div>
  );
}
