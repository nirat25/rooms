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
        <div className="dr-modal-header px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="h-8 w-8 rounded-lg bg-indigo-100 text-indigo-600 flex items-center justify-center">
              <Users className="h-5 w-5" />
            </div>
            <h2 id={headingId} className="text-lg font-bold text-slate-800">Team Settings</h2>
          </div>
          <button 
            onClick={onClose}
            type="button"
            aria-label="Close Team Settings"
            data-testid="team-modal-close"
            className="p-2 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-8">
          
          {/* Invite Section */}
          <section>
            <h3 className="text-sm font-bold text-slate-800 mb-4 flex items-center gap-2">
              <UserPlus className="h-4 w-4 text-slate-400" />
              Invite Teammate
            </h3>
            
            <form onSubmit={handleInvite} className="bg-slate-50 border border-slate-200/60 rounded-xl p-4 flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  ref={inviteInputRef}
                  type="text"
                  aria-label="Invitee username"
                  placeholder="Username"
                  value={inviteUsername}
                  onChange={(e) => setInviteUsername(e.target.value)}
                  data-testid="invite-username-input"
                  className="flex-1 px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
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
                  className="px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-indigo-500/20 focus:border-indigo-500"
                >
                  <option value="collaborator">Collaborator</option>
                  <option value="commenter">Commenter</option>
                  <option value="viewer">Viewer</option>
                </select>
                <button
                  type="submit"
                  disabled={isInviting || !inviteUsername.trim()}
                  data-testid="invite-submit-button"
                  className="bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg text-sm font-semibold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  {isInviting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Create invitation"}
                </button>
              </div>
              
              {error && <p data-testid="invite-error-alert" className="text-sm text-rose-500 font-medium">{error}</p>}
              {successMsg && <p data-testid="invite-success-alert" className="text-sm text-emerald-600 font-medium">{successMsg}</p>}
            </form>
          </section>

          {/* Members List */}
          <section>
            <h3 className="text-sm font-bold text-slate-800 mb-4 flex items-center gap-2">
              <Shield className="h-4 w-4 text-slate-400" />
              Existing Members
            </h3>
            
            <div className="border border-slate-200/60 rounded-xl overflow-hidden">
              {isLoading ? (
                <div className="p-8 flex items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-slate-300" />
                </div>
              ) : members.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  No members found.
                </div>
              ) : (
                <ul className="divide-y divide-slate-100">
                  {members.map((member, idx) => (
                    <li key={idx} className="p-4 flex items-center justify-between hover:bg-slate-50/50 transition-colors">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold uppercase">
                          {member.username.charAt(0)}
                        </div>
                        <div>
                          <p data-testid={`member-username-${member.username.toLowerCase()}`} className="text-sm font-bold text-slate-800">{member.username}</p>
                          <p data-testid={`member-role-${member.username.toLowerCase()}`} className="text-xs text-slate-500 capitalize">{member.role}</p>
                        </div>
                      </div>
                      
                      <div className="flex items-center gap-2">
                        <select
                          value={member.role}
                          onChange={(e) => handleRoleChange(member, e.target.value)}
                          className="px-2.5 py-1.5 border border-slate-200 rounded-md text-xs font-semibold capitalize bg-white text-slate-600 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                        >
                          <option value="collaborator">Collaborator</option>
                          <option value="commenter">Commenter</option>
                          <option value="viewer">Viewer</option>
                        </select>
                        <button
                          onClick={() => handleRemoveMember(member)}
                          className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                          title="Remove user"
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
