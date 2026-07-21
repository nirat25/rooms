"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, Inbox, Loader2, RefreshCw, X } from "lucide-react";
import { useModalDialog } from "../useModalDialog";

export interface InvitationCard {
  id: string;
  intendedRole: "viewer" | "commenter" | "collaborator";
  expiresAt: string;
  inviterDisplayName: string;
  workspaceName: string;
  roomTitle: string;
  roomKind: "decision_room" | "legacy";
  revision: number;
}

type InboxResponse = { invitations?: unknown; error?: unknown; success?: unknown };

export interface AcceptedInvitationRoom {
  id: string;
  workspaceId: string;
  title: string;
  kind: "decision_room" | "legacy";
  revision: number;
}

interface InvitationInboxProps {
  onAccepted: (room: AcceptedInvitationRoom) => Promise<void>;
}

function isInvitationCard(value: unknown): value is InvitationCard {
  if (!value || typeof value !== "object") return false;
  const card = value as Record<string, unknown>;
  return typeof card.id === "string"
    && (card.intendedRole === "viewer" || card.intendedRole === "commenter" || card.intendedRole === "collaborator")
    && typeof card.expiresAt === "string"
    && typeof card.inviterDisplayName === "string"
    && typeof card.workspaceName === "string"
    && typeof card.roomTitle === "string"
    && (card.roomKind === "decision_room" || card.roomKind === "legacy")
    && typeof card.revision === "number";
}

function messageFrom(response: InboxResponse | null, fallback: string): string {
  return typeof response?.error === "string" ? response.error : fallback;
}

function expiryLabel(expiresAt: string): string {
  const date = new Date(expiresAt);
  return Number.isNaN(date.valueOf())
    ? "Expiry unavailable"
    : `Expires ${date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`;
}

function acceptedRoom(value: unknown): AcceptedInvitationRoom | null {
  if (!value || typeof value !== "object") return null;
  const room = value as Record<string, unknown>;
  return typeof room.id === "string"
    && typeof room.workspaceId === "string"
    && typeof room.title === "string"
    && (room.kind === "decision_room" || room.kind === "legacy")
    && typeof room.revision === "number"
    ? room as unknown as AcceptedInvitationRoom
    : null;
}

/**
 * Caller-scoped invitation inbox. The API deliberately returns only pending,
 * unexpired cards; this component never receives or derives room content.
 */
export default function InvitationInbox({ onAccepted }: InvitationInboxProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [cards, setCards] = useState<InvitationCard[]>([]);
  const [error, setError] = useState("");
  const [workingId, setWorkingId] = useState<string | null>(null);
  const headingId = useId();
  const didAutoOpen = useRef(false);
  const dialogRef = useModalDialog<HTMLDivElement>({
    isOpen,
    onClose: () => setIsOpen(false),
    closeDisabled: workingId !== null,
  });

  const refresh = async () => {
    setIsLoading(true);
    setError("");
    try {
      const response = await fetch("/api/invitations", { cache: "no-store" });
      const data: InboxResponse | null = await response.json().catch(() => null);
      if (!response.ok) {
        setError(messageFrom(data, "Unable to load invitations right now."));
        return;
      }
      const next = Array.isArray(data?.invitations) ? data.invitations.filter(isInvitationCard) : [];
      setCards(next);
      // A just-signed-in invited reviewer should see the inbox without having
      // to discover a secondary navigation control. Empty accounts are never
      // interrupted with an empty dialog.
      if (!didAutoOpen.current && next.length > 0) {
        didAutoOpen.current = true;
        setIsOpen(true);
      }
    } catch {
      setError("Unable to load invitations right now.");
    } finally {
      setHasLoaded(true);
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void refresh();
  }, []);

  const respond = async (card: InvitationCard, action: "accept" | "decline") => {
    setWorkingId(card.id);
    setError("");
    try {
      const response = await fetch(`/api/invitations/${encodeURIComponent(card.id)}/${action}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedRevision: card.revision }),
      });
      const data: InboxResponse | null = await response.json().catch(() => null);
      if (response.status === 409) {
        await refresh();
        setError("This invitation changed. The inbox has been refreshed.");
        return;
      }
      if (!response.ok) {
        setError(messageFrom(data, `Unable to ${action} this invitation.`));
        return;
      }
      if (action === "accept") {
        const room = acceptedRoom(data && typeof data === "object" ? (data as { room?: unknown }).room : null);
        if (!room) {
          setError("Invitation accepted, but the room could not be opened. Refresh the workspace.");
          await refresh();
          return;
        }
        await onAccepted(room);
        setIsOpen(false);
      }
      // The server, not the client, owns membership and invitation status.
      // Reload to reflect expiry/revocation or any concurrent action exactly.
      await refresh();
    } catch {
      setError(`Unable to ${action} this invitation.`);
    } finally {
      setWorkingId(null);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="dr-nav-tour-btn"
        aria-haspopup="dialog"
        aria-label={cards.length ? `Invitations (${cards.length} pending)` : "Invitations"}
        data-testid="invitation-inbox-button"
      >
        <Inbox size={14} />
        <span>Invitations{cards.length ? ` (${cards.length})` : ""}</span>
      </button>

      {isOpen && typeof document !== "undefined" && createPortal(
        <div className="dr-modal-scrim fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6">
          <div
            ref={dialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={headingId}
            tabIndex={-1}
            className="dr-modal w-full max-w-lg overflow-hidden shadow-2xl outline-none"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-4 py-4 sm:px-6">
              <div>
                <h2 id={headingId} className="text-base font-bold text-slate-900">Your invitations</h2>
                <p className="mt-1 text-sm text-slate-600">Accepting creates your direct room access.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                disabled={workingId !== null}
                aria-label="Close invitations"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-800 disabled:opacity-50"
              >
                <X size={18} />
              </button>
            </div>

            <div className="max-h-[min(60vh,32rem)] overflow-y-auto p-4 sm:p-6">
              {error && (
                <div role="alert" className="mb-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700">
                  {error}
                </div>
              )}

              {isLoading && !hasLoaded ? (
                <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-600" aria-live="polite">
                  <Loader2 className="h-4 w-4 animate-spin" /> Loading invitations…
                </div>
              ) : cards.length === 0 ? (
                <div className="py-8 text-center">
                  <Inbox className="mx-auto h-7 w-7 text-slate-400" />
                  <p className="mt-3 text-sm font-semibold text-slate-800">No pending invitations</p>
                  <p className="mt-1 text-sm text-slate-600">When someone invites this username to a room, it will appear here.</p>
                </div>
              ) : (
                <ul className="space-y-3" aria-live="polite">
                  {cards.map((card) => {
                    const isWorking = workingId === card.id;
                    return (
                      <li key={card.id} className="rounded-xl border border-slate-200 bg-slate-50 p-3 sm:p-4">
                        <p className="break-words text-sm font-bold text-slate-900">{card.roomTitle}</p>
                        <p className="mt-1 text-xs text-slate-600">{card.workspaceName} · invited by {card.inviterDisplayName}</p>
                        <p className="mt-2 text-xs font-medium capitalize text-slate-600">{card.intendedRole} access · {expiryLabel(card.expiresAt)}</p>
                        <div className="mt-4 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
                          <button
                            type="button"
                            disabled={isWorking}
                            onClick={() => void respond(card, "decline")}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            Decline
                          </button>
                          <button
                            type="button"
                            disabled={isWorking}
                            onClick={() => void respond(card, "accept")}
                            className="inline-flex items-center justify-center gap-1 rounded-lg bg-indigo-600 px-3 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            {isWorking ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
                            Accept invitation
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="flex justify-end border-t border-slate-200 px-4 py-3 sm:px-6">
              <button
                type="button"
                onClick={() => void refresh()}
                disabled={isLoading || workingId !== null}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${isLoading ? "animate-spin" : ""}`} /> Refresh
              </button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}
