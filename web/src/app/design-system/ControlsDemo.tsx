"use client";

import { useState, type CSSProperties } from "react";
import { Check, ConfirmStep, CopyButton, SubmitButton } from "@/ui";

const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));

/** Every shared control and its states. */
export function ControlsDemo() {
  const [bad, setBad] = useState(false);
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState(["Price list agreed", "Invoice wording", "Launch date"]);
  const [done, setDone] = useState(false);
  const [deleted, setDeleted] = useState(0);
  const [sent, setSent] = useState(0);

  return (
    <div className="ds-ctl">
      <div className="ds-card">
        <h3>Buttons</h3>
        <div className="ds-row">
          <button type="button" className="rc-btn">
            Save changes
          </button>
          <button type="button" className="rc-btn-quiet">
            Rename
          </button>
          <button type="button" className="rc-btn-danger">
            Remove
          </button>
        </div>
        <div className="ds-row">
          <button type="button" className="rc-btn" disabled>
            Unavailable
          </button>
          <button type="button" className="rc-btn-quiet" disabled>
            Locked
          </button>
          <button type="button" className="rm-act">
            Claim
          </button>
          <button type="button" className="rm-act rm-act-text">
            Release
          </button>
          <a className="rc-link" href="#h-controls">
            A text link
          </a>
        </div>
        <form
          className="ds-row"
          action={async () => {
            await wait(2500);
            setSent((n) => n + 1);
          }}
        >
          <SubmitButton>Send the report</SubmitButton>
          <span className="ds-note">Sent {sent}. A spinner shows after 400 ms.</span>
        </form>
        <div className="ds-row">
          <SubmitButton type="button" pending>
            Create room
          </SubmitButton>
          <SubmitButton type="button" tone="quiet" pending>
            Add person
          </SubmitButton>
          <CopyButton text="https://example.test/invite" label="Copy link" />
          <CopyButton text="rooms" tone="main" />
        </div>
      </div>

      <div className="ds-card">
        <h3>Fields</h3>
        <label>
          Room name
          <input className="rc-input" defaultValue="EU billing" />
        </label>
        <label>
          Note
          <textarea className="rc-input" placeholder="Grows as you type" />
        </label>
        <label>
          Owner
          <select className="rc-input" defaultValue="maya">
            <option value="maya">Maya Okafor</option>
            <option value="dev">Dev Rao</option>
          </select>
        </label>
        <label>
          Email
          <input className="rc-input" type="email" defaultValue="maya@" aria-invalid={bad || undefined} aria-describedby={bad ? "ds-email-error" : undefined} />
          {bad ? (
            <span className="rc-error ds-block" id="ds-email-error">
              Write the whole address.
            </span>
          ) : null}
        </label>
        <div className="ds-row">
          <button type="button" className="rc-btn-quiet" onClick={() => setBad((v) => !v)}>
            {bad ? "Clear the error" : "Show the error"}
          </button>
        </div>
        <label>
          Token
          <input className="rc-input" disabled defaultValue="Shown once" />
        </label>
      </div>

      <div className="ds-card">
        <h3>Choices</h3>
        <label className="ds-check">
          <input type="checkbox" className="rc-check" defaultChecked /> Email me the summary
        </label>
        <label className="ds-check">
          <input type="checkbox" className="rc-check" /> Include settled items
        </label>
        <label className="ds-check">
          <input type="checkbox" className="rc-check" disabled /> Needs an owner
        </label>
        <label className="ds-check">
          <input type="radio" name="ds-scope" className="rc-radio" defaultChecked /> This room
        </label>
        <label className="ds-check">
          <input type="radio" name="ds-scope" className="rc-radio" /> Every room
        </label>
        <div className="ds-row">
          <button type="button" className="rc-btn-quiet" aria-pressed={done} onClick={() => setDone((v) => !v)}>
            Mark it done
            <Check on={done} />
          </button>
        </div>
        <details className="rc-disclosure">
          <summary>More options</summary>
          <p className="ds-note">The chevron turns and the content opens in place.</p>
        </details>
      </div>

      <div className="ds-card">
        <h3>Second step, reveal, arrival</h3>
        <ConfirmStep
          label="Delete room"
          title="Delete EU billing?"
          detail="Its messages, tasks and decisions are removed for everyone. This cannot be undone."
          confirmLabel="Delete for good"
          onConfirm={() => setDeleted((n) => n + 1)}
        />
        <span className="ds-note">Confirmed {deleted}</span>
        <button type="button" className="rc-btn-quiet" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
          Show details
        </button>
        <div className="rc-reveal" data-open={open}>
          <div>
            <p className="ds-note">Anything can sit here. It takes no space while closed.</p>
          </div>
        </div>
        <button type="button" className="rc-btn-quiet" onClick={() => setRows((r) => [...r, `New item ${r.length + 1}`])}>
          Add a row
        </button>
        <ul className="ds-list">
          {rows.map((row, i) => (
            <li key={row} className="rc-arrive" style={{ "--i": i < 3 ? i : 0 } as CSSProperties}>
              {row}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
