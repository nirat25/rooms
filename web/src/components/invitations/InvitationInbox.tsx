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
            className="dr-modal w-full max-w-lg overflow-hidden outline-none"
          >
            <div className="dr-modal-header">
              <div>
                <h2 id={headingId} className="dr-modal-title">Your invitations</h2>
                <p className="mt-1 dr-field-hint">Accepting creates your direct room access.</p>
              </div>
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                disabled={workingId !== null}
                aria-label="Close invitations"
                className="dr-modal-close"
              >
                <X size={18} />
              </button>
            </div>

            <div className="dr-modal-body" style={{ maxHeight: "min(60vh, 32rem)" }}>
              {error && (
                <div role="alert" className="dr-notice dr-notice-error" style={{ marginBottom: 16 }}>
                  {error}
                </div>
              )}

              {isLoading && !hasLoaded ? (
                <ul className="space-y-3" aria-live="polite" aria-busy="true">
                  {[0, 1].map((i) => (
                    <li key={i} className="dr-invite-card">
                      <span className="dr-skeleton dr-skeleton-text" style={{ width: "60%" }} />
                      <span className="dr-skeleton dr-skeleton-text" style={{ width: "80%", marginTop: 8 }} />
                      <span className="dr-skeleton dr-skeleton-text" style={{ width: "40%", marginTop: 6 }} />
                    </li>
                  ))}
                </ul>
              ) : cards.length === 0 ? (
                <div className="dr-inbox-empty">
                  <Inbox className="mx-auto h-7 w-7" style={{ color: "var(--dr-ink-muted, #64748b)" }} />
                  <p className="dr-inbox-empty-title">No pending invitations</p>
                  <p className="dr-inbox-empty-copy">When someone invites this username to a room, it will appear here.</p>
                </div>
              ) : (
                <ul className="space-y-3" aria-live="polite">
                  {cards.map((card) => {
                    const isWorking = workingId === card.id;
                    return (
                      <li key={card.id} className="dr-invite-card">
                        <p className="dr-invite-card-title">{card.roomTitle}</p>
                        <p className="dr-invite-card-meta">{card.workspaceName} · invited by {card.inviterDisplayName}</p>
                        <p className="dr-invite-card-role">{card.intendedRole} access · {expiryLabel(card.expiresAt)}</p>
                        <div className="dr-invite-card-actions">
                          <button
                            type="button"
                            disabled={isWorking}
                            onClick={() => void respond(card, "decline")}
                            className="dr-btn dr-btn-danger"
                          >
                            Decline
                          </button>
                          <button
                            type="button"
                            disabled={isWorking}
                            onClick={() => void respond(card, "accept")}
                            className="dr-btn dr-btn-primary"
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

            <div className="dr-modal-footer">
              <button
                type="button"
                onClick={() => void refresh()}
                disabled={isLoading || workingId !== null}
                className="dr-btn dr-btn-ghost dr-btn-sm"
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
