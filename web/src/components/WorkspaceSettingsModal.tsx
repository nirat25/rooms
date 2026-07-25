import React, { useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { X, Users, UserPlus, Loader2, Shield } from "lucide-react";

interface WorkspaceSettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  workspaceId: string | null;
}

export default function WorkspaceSettingsModal({ isOpen, onClose, workspaceId }: WorkspaceSettingsModalProps) {
  const [members, setMembers] = useState<{username: string, role: string}[]>([]);
  const [workspaceName, setWorkspaceName] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [inviteUsername, setInviteUsername] = useState("");
  const [isInviting, setIsInviting] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");
  const [mounted, setMounted] = useState(false);
  const [canManageWorkspace, setCanManageWorkspace] = useState(false);

  useEffect(() => {
    setMounted(true);
    if (isOpen && workspaceId) {
      fetchWorkspaceDetails();
      setSuccessMsg("");
      setError("");
    }
  }, [isOpen, workspaceId]);

  const fetchWorkspaceDetails = async () => {
    setIsLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/collab/workspaces?workspaceId=${workspaceId}`);
      const data = await res.json();
      if (res.ok) {
        setWorkspaceName(data.name || "");
        setMembers(data.members || []);
        setCanManageWorkspace(Boolean(data.capabilities?.includes("workspace.member_manage")));
      } else {
        setError(data.error || "Failed to fetch workspaces");
      }
    } catch (err: any) {
      setError(err.message || "An error occurred fetching workspaces");
    } finally {
      setIsLoading(false);
    }
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteUsername.trim() || !workspaceId) return;
    
    setIsInviting(true);
    setError("");
    setSuccessMsg("");
    
    try {
      const res = await fetch("/api/collab/workspaces/invite", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: inviteUsername.trim(), workspaceId })
      });
      const data = await res.json();
      
      if (res.ok && data.success) {
        setSuccessMsg("User invited to workspace successfully");
        setInviteUsername("");
        await fetchWorkspaceDetails(); // Refresh the list
      } else {
        setError(data.error || "Failed to invite user");
      }
    } catch (err: any) {
      setError(err.message || "An error occurred sending the invite");
    } finally {
      setIsInviting(false);
    }
  };

  const handleRemove = async (username: string) => {
    if (!workspaceId) return;
    
    setError("");
    setSuccessMsg("");
    
    try {
      const res = await fetch("/api/collab/workspaces/remove", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, workspaceId })
      });
      const data = await res.json();
      
      if (res.ok && data.success) {
        setSuccessMsg(`User ${username} removed successfully`);
        await fetchWorkspaceDetails(); // Refresh the list
      } else {
        setError(data.error || "Failed to remove user");
      }
    } catch (err: any) {
      setError(err.message || "An error occurred removing the user");
    }
  };

  if (!isOpen || !mounted) return null;

  return createPortal(
    <div className="dr-modal-scrim fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="dr-modal w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">

        {/* Header */}
        <div className="dr-modal-header">
          <div className="flex items-center gap-2">
            <div className="dr-member-avatar" aria-hidden="true">
              <SettingsIcon className="h-4 w-4" />
            </div>
            <h2 className="dr-modal-title">{workspaceName} settings</h2>
          </div>
          <button
            onClick={onClose}
            className="dr-modal-close"
            aria-label="Close workspace settings"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="dr-modal-body flex-1 space-y-8">

          {/* Invite Section — only visible to owners/admins */}
          {canManageWorkspace && (
          <section>
            <h3 className="dr-modal-section-title">
              <UserPlus className="h-4 w-4" />
              Invite to workspace
            </h3>

            <form onSubmit={handleInvite} className="dr-modal-panel flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  placeholder="Username"
                  aria-label="Invitee username"
                  value={inviteUsername}
                  onChange={(e) => setInviteUsername(e.target.value)}
                  className="dr-input flex-1"
                  required
                />
                <button
                  type="submit"
                  disabled={isInviting || !inviteUsername.trim()}
                  className="dr-btn dr-btn-primary"
                >
                  {isInviting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Invite"}
                </button>
              </div>

              {error && <p role="alert" className="dr-notice dr-notice-error">{error}</p>}
              {successMsg && <p role="status" className="dr-notice dr-notice-success">{successMsg}</p>}
            </form>
          </section>
          )}

          {/* Members List */}
          <section>
            <h3 className="dr-modal-section-title">
              <Shield className="h-4 w-4" />
              Workspace members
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
                          <p className="dr-member-name">{member.username}</p>
                          <p className="dr-member-role">{member.role}</p>
                        </div>
                      </div>
                      {canManageWorkspace && (
                      <button
                        onClick={() => handleRemove(member.username)}
                        title="Remove member"
                        aria-label={`Remove ${member.username}`}
                        className="dr-icon-danger"
                      >
                        <X className="h-4 w-4" />
                      </button>
                      )}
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

function SettingsIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );
}
