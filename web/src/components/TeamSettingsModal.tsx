import React, { useState, useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { X, Users, UserPlus, Loader2, Shield, Trash2 } from "lucide-react";
import type { DocumentStateV2 } from "htmlcollab-app/persistence";
import { useModalDialog } from "./useModalDialog";

interface TeamSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeDocumentId: string | null;
  activeWorkspaceId: string | null;
  roomRevision: number | null;
  onRoomState: (state: DocumentStateV2) => void;
  onAccessLost: () => void;
}

export default function TeamSettingsModal({ isOpen, onClose, activeDocumentId, activeWorkspaceId, roomRevision, onRoomState, onAccessLost }: TeamSettingsModalProps) {
  const [members, setMembers] = useState<{id: string, username: string, role: string}[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [inviteUsername, setInviteUsername] = useState("");
  const [inviteRole, setInviteRole] = useState("collaborator");
  const [isInviting, setIsInviting] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [mounted, setMounted] = useState(false);
  const [workspaceMembers, setWorkspaceMembers] = useState<{username: string, role: string}[]>([]);
  const headingId = useId();
  const inviteInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useModalDialog<HTMLDivElement>({
    isOpen: isOpen && mounted,
    onClose,
    initialFocusRef: inviteInputRef,
    closeDisabled: isInviting,
  });

  useEffect(() => {
    setMounted(true);
    if (isOpen) {
      fetchMembers();
      fetchWorkspaceMembers();
      setSuccessMsg("");
      setError("");
    }
  }, [isOpen, activeWorkspaceId]);

  const fetchWorkspaceMembers = async () => {
    if (!activeWorkspaceId) return;
    try {
      const res = await fetch(`/api/collab/workspaces`);
      const data = await res.json();
      if (res.ok) {
        const ws = data.find((w: any) => w.id === activeWorkspaceId);
        if (ws) {
          setWorkspaceMembers(ws.members || []);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const fetchMembers = async () => {
    if (!activeDocumentId) {
      setMembers([]);
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/team/members?documentId=${activeDocumentId}`);
      const data = await res.json();
      if (res.ok && data.success) {
        setMembers(data.members || []);
      } else {
        setError(data.error || "Failed to fetch members");
      }
    } catch (err: any) {
      setError(err.message || "An error occurred fetching members");
    } finally {
      setIsLoading(false);
    }
  };

  const command = async (commandName: string, input: Record<string, unknown>) => {
    if (!activeDocumentId || roomRevision === null) {
      setError("This room has not loaded yet.");
      return false;
    }
    const response = await fetch("/api/collab/commands", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ documentId: activeDocumentId, expectedRevision: roomRevision, command: commandName, ...input }),
    });
    const data: unknown = await response.json().catch(() => null);
    if (response.status === 401 || response.status === 403) {
      onAccessLost();
      setError("You no longer have access to this room.");
      return false;
    }
    if (response.status === 409) {
      setError("This room changed. Refresh and retry your action.");
      return false;
    }
    const state = data && typeof data === "object" ? (data as { state?: unknown }).state : null;
    if (!response.ok || !state || typeof state !== "object" || (state as { schemaVersion?: unknown }).schemaVersion !== 2) {
      setError(data && typeof data === "object" && typeof (data as { error?: unknown }).error === "string"
        ? (data as { error: string }).error : "Unable to update room members.");
      return false;
    }
    onRoomState(state as DocumentStateV2);
    return true;
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteUsername.trim() || !activeDocumentId) return;
    
    setIsInviting(true);
    setError("");
    setSuccessMsg("");
    
    try {
      const ok = await command("inviteRoomMember", {
        normalizedUsername: inviteUsername.trim().normalize("NFKC").trim().toLocaleLowerCase("en-US"),
        role: inviteRole,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
      });
      if (ok) {
        setSuccessMsg("Invitation created. Access begins only after that account accepts it.");
        setInviteUsername("");
        setInviteRole("collaborator");
        await fetchMembers(); // Refresh the list
      }
    } catch (err: any) {
      setError(err.message || "An error occurred sending the invite");
    } finally {
      setIsInviting(false);
    }
  };

  const handleRoleChange = async (member: { id: string; username: string }, newRole: string) => {
    if (!activeDocumentId) return;
    try {
      const ok = await command("changeRoomRole", { targetAccountId: member.id, role: newRole });
      if (ok) await fetchMembers();
    } catch (err: any) {
      setError(err.message || "An error occurred updating role");
    }
  };

  const handleRemoveMember = async (member: { id: string; username: string }) => {
    if (!activeDocumentId) return;
    try {
      const ok = await command("removeRoomMember", { targetAccountId: member.id });
      if (ok) {
        setSuccessMsg(`Removed ${member.username}`);
        await fetchMembers();
      }
    } catch (err: any) {
      setError(err.message || "An error occurred removing user");
    }
  };

  if (!isOpen || !mounted) return null;

  return createPortal(
    <div className="dr-modal-scrim fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={headingId}
        tabIndex={-1}
        className="dr-modal dr-team-modal w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh] outline-none"
      >
        
        {/* Header */}
        <div className="dr-modal-header">
          <div className="flex items-center gap-2">
            <div className="dr-member-avatar" aria-hidden="true">
              <Users className="h-4 w-4" />
            </div>
            <h2 id={headingId} className="dr-modal-title">Team settings</h2>
          </div>
          <button
            onClick={onClose}
            type="button"
            aria-label="Close team settings"
            data-testid="team-modal-close"
            className="dr-modal-close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="dr-modal-body flex-1 space-y-8">

          {/* Invite Section */}
          <section>
            <h3 className="dr-modal-section-title">
              <UserPlus className="h-4 w-4" />
              Invite teammate
            </h3>

            <form onSubmit={handleInvite} className="dr-modal-panel flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  ref={inviteInputRef}
                  type="text"
                  aria-label="Invitee username"
                  placeholder="Username"
                  value={inviteUsername}
                  onChange={(e) => setInviteUsername(e.target.value)}
                  data-testid="invite-username-input"
                  className="dr-input flex-1"
                  required
                  list="workspace-members-list"
                />
                <datalist id="workspace-members-list">
                  {workspaceMembers.filter(wm => !members.some(m => m.username.toLowerCase() === wm.username.toLowerCase())).map(wm => (
                    <option key={wm.username} value={wm.username} />
                  ))}
                </datalist>
                <select
                  aria-label="Invitation role"
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value)}
                  data-testid="invite-role-select"
                  className="dr-select"
                >
                  <option value="collaborator">Collaborator</option>
                  <option value="commenter">Commenter</option>
                  <option value="viewer">Viewer</option>
                </select>
                <button
                  type="submit"
                  disabled={isInviting || !inviteUsername.trim()}
                  data-testid="invite-submit-button"
                  className="dr-btn dr-btn-primary"
                >
                  {isInviting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create invitation"}
                </button>
              </div>

              {error && <p data-testid="invite-error-alert" role="alert" className="dr-notice dr-notice-error">{error}</p>}
              {successMsg && <p data-testid="invite-success-alert" role="status" className="dr-notice dr-notice-success">{successMsg}</p>}
            </form>
          </section>

          {/* Members List */}
          <section>
            <h3 className="dr-modal-section-title">
              <Shield className="h-4 w-4" />
              Members
            </h3>

            <div className="dr-member-list">
              {isLoading ? (
                <ul className="dr-member-list-inner" aria-hidden="true">
                  {[0, 1, 2].map((i) => (
                    <li key={i} className="dr-member-row">
                      <div className="dr-member-id">
                        <span className="dr-skeleton" style={{ width: 34, height: 34, borderRadius: 999 }} />
                        <div style={{ display: "grid", gap: 6 }}>
                          <span className="dr-skeleton dr-skeleton-text" style={{ width: 120 }} />
                          <span className="dr-skeleton dr-skeleton-text" style={{ width: 70 }} />
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              ) : members.length === 0 ? (
                <div className="dr-member-empty">
                  No members yet.
                </div>
              ) : (
                <ul className="dr-member-list-inner">
                  {members.map((member, idx) => (
                    <li key={idx} className="dr-member-row">
                      <div className="dr-member-id">
                        <div className="dr-member-avatar">
                          {member.username.charAt(0)}
                        </div>
                        <div style={{ minWidth: 0 }}>
                          <p data-testid={`member-username-${member.username.toLowerCase()}`} className="dr-member-name">{member.username}</p>
                          <p data-testid={`member-role-${member.username.toLowerCase()}`} className="dr-member-role">{member.role}</p>
                        </div>
                      </div>

                      <div className="dr-member-actions">
                        <select
                          value={member.role}
                          onChange={(e) => handleRoleChange(member, e.target.value)}
                          aria-label={`Role for ${member.username}`}
                          className="dr-select"
                        >
                          <option value="collaborator">Collaborator</option>
                          <option value="commenter">Commenter</option>
                          <option value="viewer">Viewer</option>
                        </select>
                        <button
                          onClick={() => handleRemoveMember(member)}
                          className="dr-icon-danger"
                          title="Remove member"
                          aria-label={`Remove ${member.username}`}
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>

        </div>
      </div>
    </div>,
    document.body
  );
}
