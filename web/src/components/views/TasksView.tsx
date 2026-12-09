import { byText, type ItemView, type RoomView } from "@/lib/room-view";

// Wave 2: a simple, correct list. Wave 3 replaces this file with the full tasks view.

function Task({ t }: { t: ItemView }) {
  return (
    <li className="rv-item" data-item-ref={t.ref}>
      <p className="rv-title">
        <span>{t.title}</span>
      </p>
      {t.body ? <p className="rv-body">{t.body}</p> : null}
      <p className="rv-meta">
        {t.claimedBy ? <span>Held by {byText(t.claimedBy)}</span> : <span>By {byText(t.by)}</span>}
      </p>
    </li>
  );
}

function Group({ title, items }: { title: string; items: ItemView[] }) {
  return (
    <section>
      <h3 className="rv-group">
        {title} <span className="rv-n">{items.length}</span>
      </h3>
      {items.length ? (
        <ul>
          {items.map((t) => (
            <Task key={t.id} t={t} />
          ))}
        </ul>
      ) : (
        <p className="rv-empty">None.</p>
      )}
    </section>
  );
}

export function TasksView({ view }: { view: RoomView }) {
  return (
    <div className="rv">
      <Group title="Unclaimed" items={view.tasks.open} />
      <Group title="In progress" items={view.tasks.claimed} />
      <Group title="Done" items={view.tasks.done} />
    </div>
  );
}
