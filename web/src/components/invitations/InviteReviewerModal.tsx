"use client";

import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import { Loader2, UserPlus, X } from "lucide-react";
import type { DocumentStateV2 } from "htmlcollab-app/persistence";
import { useModalDialog } from "../useModalDialog";

interface InviteReviewerModalProps {
  isOpen: boolean;
  onClose: () => void;
  documentId: string | null;
  expectedRevision: number | null;
  onRoomState: (state: DocumentStateV2) => void;
  onAccessLost: () => void;
  onRevisionConflict: () => Promise<void>;
}

function normalizedUsername(value: string): string {
  return value.normalize("NFKC").trim().toLocaleLowerCase("en-US");
}

/** Owner-only, deliberately narrow invitation creation surface. */
export default function InviteReviewerModal({
  isOpen, onClose, documentId, expectedRevision, onRoomState, onAccessLost, onRevisionConflict,
}: InviteReviewerModalProps) {
  const [username, setUsername] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const headingId = useId();
  const dialogRef = useModalDialog<HTMLDivElement>({
    isOpen,
    onClose,
    initialFocusRef: inputRef,
    closeDisabled: isSubmitting,
  });

  useEffect(() => {
    if (!isOpen) return;
    setError("");
    setSuccess("");
  }, [isOpen]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const normalized = normalizedUsername(username);
    if (!documentId || expectedRevision === null) {
      setError("This room has not loaded yet.");
      return;
    }
    if (!normalized) {
      setError("Enter the reviewer’s username.");
      return;
    }
    setIsSubmitting(true);
    setError("");
    setSuccess("");
    try {
      const response = await fetch("/api/collab/commands", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          documentId,
          expectedRevision,
          command: "inviteRoomMember",
          normalizedUsername: normalized,
          role: "viewer",
          expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        }),
      });
      const data: unknown = await response.json().catch(() => null);
      if (response.status === 401 || response.status === 403) {
        onAccessLost();
        setError("You no longer have access to invite reviewers.");
        return;
      }
      if (response.status === 409) {
        await onRevisionConflict();
        setError("This room changed and was refreshed. Retry your invitation.");
        return;
      }
      const state = data && typeof data === "object" ? (data as { state?: unknown }).state : null;
      if (!response.ok || !state || typeof state !== "object" || (state as { schemaVersion?: unknown }).schemaVersion !== 2) {
        const message = data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string"
          ? (data as { error: string }).error : "Unable to create invitation.";
        setError(message);
        return;
      }
      onRoomState(state as DocumentStateV2);
      setUsername("");
      setSuccess("Invitation created for seven days. Access begins only after that account accepts it.");
    } catch {
      setError("Unable to create invitation.");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!isOpen || typeof document === "undefined") return null;

  return createPortal(
    <div className="dr-modal-scrim fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={headingId} tabIndex={-1} className="dr-modal w-full max-w-md p-4 shadow-2xl outline-none sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={headingId} className="text-base font-bold text-slate-900">Invite reviewer</h2>
            <p className="mt-1 text-sm text-slate-600">Create a seven-day viewer invitation for an account username.</p>
          </div>
          <button type="button" onClick={onClose} disabled={isSubmitting} aria-label="Close invite reviewer" className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 disabled:opacity-50">
            <X size={18} />
          </button>
        </div>

        <form className="mt-5 space-y-4" onSubmit={submit}>
          <div>
            <label htmlFor="invite-reviewer-username" className="block text-sm font-semibold text-slate-800">Reviewer username</label>
            <input
              ref={inputRef}
              id="invite-reviewer-username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              autoComplete="username"
              required
              data-testid="invite-reviewer-username"
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-indigo-500 focus:ring-2 focus:ring-indigo-500/20"
              placeholder="e.g. alex"
            />
          </div>
          <p className="text-xs leading-5 text-slate-600">No email is sent. Share the product URL and invited username separately; no room link or secret is created.</p>
          {error && <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">{error}</p>}
          {success && <p role="status" className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{success}</p>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <button type="button" onClick={onClose} disabled={isSubmitting} className="rounded-lg px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50">Close</button>
            <button type="submit" disabled={isSubmitting || !username.trim()} data-testid="invite-reviewer-submit" className="inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50">
              {isSubmitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              Create invitation
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
}
