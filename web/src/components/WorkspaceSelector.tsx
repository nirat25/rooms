import React, { useRef, useState, useEffect } from "react";
import { Folder, Plus, Settings, ChevronDown, Crown, Users, X } from "lucide-react";
import { useSession } from "next-auth/react";
import { useModalDialog } from "@/components/useModalDialog";
import "@/app/decision-room.css";

interface Workspace {
  id: string;
  name: string;
  ownerAccountId: string;
  capabilities?: readonly string[];
}

interface WorkspaceSelectorProps {
  activeWorkspaceId: string | null;
  onSelectWorkspace: (id: string) => void;
  onOpenSettings: () => void;
}

export default function WorkspaceSelector({ activeWorkspaceId, onSelectWorkspace, onOpenSettings }: WorkspaceSelectorProps) {
  const { data: session } = useSession();
  const accountId = typeof (session?.user as { accountId?: unknown } | undefined)?.accountId === "string"
    ? (session!.user as { accountId: string }).accountId : null;

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [newWorkspaceName, setNewWorkspaceName] = useState("");
  const [createError, setCreateError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const nameInputRef = useRef<HTMLInputElement>(null);

  const closeCreateModal = () => {
    if (isSubmitting) return;
    setIsCreateModalOpen(false);
    setNewWorkspaceName("");
    setCreateError("");
  };

  const createDialogRef = useModalDialog<HTMLDivElement>({
    isOpen: isCreateModalOpen,
    onClose: closeCreateModal,
    initialFocusRef: nameInputRef,
    closeDisabled: isSubmitting,
  });

  useEffect(() => {
    if (accountId) fetchWorkspaces();
  }, [accountId, activeWorkspaceId]);

  const fetchWorkspaces = async () => {
    try {
      const res = await fetch("/api/collab/workspaces");
      if (res.ok) {
        const data = await res.json();
        setWorkspaces(data);
        if (!activeWorkspaceId && data.length > 0) {
          onSelectWorkspace(data[0].id);
        }
      }
    } catch (e) {
      console.error(e);
    }
  };

  const handleCreateWorkspace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newWorkspaceName.trim() || isSubmitting) return;
    setIsSubmitting(true);
    setCreateError("");
    try {
      const res = await fetch("/api/collab/workspaces", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newWorkspaceName })
      });
      if (res.ok) {
        const newWs = await res.json();
        setWorkspaces([...workspaces, newWs]);
        onSelectWorkspace(newWs.id);
        setIsCreateModalOpen(false);
        setNewWorkspaceName("");
      } else {
        let message = "Couldn't create the workspace. Try a different name.";
        try {
          const data = await res.json();
          if (typeof data?.error === "string" && data.error) message = data.error;
        } catch { /* non-JSON error body */ }
        setCreateError(message);
      }
    } catch (e) {
      console.error(e);
      setCreateError("Couldn't create the workspace. Check your connection and try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const isOwner = (ws: Workspace) => ws.ownerAccountId === accountId;

  const myWorkspaces = workspaces.filter(isOwner);
  const invitedWorkspaces = workspaces.filter((ws) => !isOwner(ws));

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId);

  const menuRowClasses =
    "w-full text-left px-3 py-2 rounded-lg text-[13px] font-medium text-slate-700 hover:bg-slate-50 transition-colors flex items-center gap-2 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700";

  const WorkspaceButton = ({ ws }: { ws: Workspace }) => {
    const isActive = activeWorkspaceId === ws.id;
    return (
      <button
        key={ws.id}
        onClick={() => {
          onSelectWorkspace(ws.id);
          setIsOpen(false);
        }}
        className={`w-full text-left px-3 py-2 rounded-lg text-[13px] transition-colors flex items-center gap-2 group cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 ${
          isActive ? "bg-indigo-700 text-white font-semibold" : "text-slate-700 font-medium hover:bg-slate-50"
        }`}
      >
        <Folder className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate flex-1">{ws.name}</span>
        {isOwner(ws) && (
          <Crown className={`h-3 w-3 shrink-0 ${isActive ? "text-white" : "text-slate-400"}`} />
        )}
      </button>
    );
  };

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="flex items-center justify-between w-full p-2 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
      >
        <div className="flex items-center gap-2 overflow-hidden">
          <Folder className="h-4 w-4 text-slate-500 shrink-0" />
          <div className="min-w-0">
            <span className="text-[13px] font-semibold text-slate-900 truncate block">
              {activeWorkspace ? activeWorkspace.name : "Select workspace"}
            </span>
            {activeWorkspace && <span className="text-[11px] text-slate-500">Workspace</span>}
          </div>
        </div>
        <ChevronDown className={`h-4 w-4 text-slate-500 shrink-0 transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </button>

      {isOpen && (
        <>
          {/* Backdrop */}
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-slate-200 rounded-xl shadow-[0_1px_2px_rgba(15,23,42,0.06)] z-50 overflow-hidden">
            <div className="max-h-72 overflow-y-auto">

              {/* My Workspaces */}
              {myWorkspaces.length > 0 && (
                <div className="p-2">
                  <p className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em]">
                    <Crown className="h-3 w-3" />
                    My workspaces
                  </p>
                  <div className="space-y-0.5 mt-1">
                    {myWorkspaces.map((ws) => <WorkspaceButton key={ws.id} ws={ws} />)}
                  </div>
                </div>
              )}

              {/* Invited To */}
              {invitedWorkspaces.length > 0 && (
                <div className={`p-2 ${myWorkspaces.length > 0 ? "border-t border-slate-200" : ""}`}>
                  <p className="flex items-center gap-1.5 px-2 py-1 text-[11px] font-bold text-slate-500 uppercase tracking-[0.06em]">
                    <Users className="h-3 w-3" />
                    Invited to
                  </p>
                  <div className="space-y-0.5 mt-1">
                    {invitedWorkspaces.map((ws) => <WorkspaceButton key={ws.id} ws={ws} />)}
                  </div>
                </div>
              )}

              {workspaces.length === 0 && (
                <div className="p-4 text-center text-[13px] italic text-slate-500">No workspaces yet</div>
              )}
            </div>

            {/* Footer actions */}
            <div className="border-t border-slate-200 p-2 space-y-1 bg-white">
              <button
                onClick={() => {
                  setIsOpen(false);
                  setIsCreateModalOpen(true);
                }}
                className={menuRowClasses}
                data-testid="new-workspace-btn"
              >
                <Plus className="h-4 w-4" />
                New workspace
              </button>

              {activeWorkspace && isOwner(activeWorkspace) && (
                <button
                  onClick={() => {
                    onOpenSettings();
                    setIsOpen(false);
                  }}
                  className={menuRowClasses}
                >
                  <Settings className="h-4 w-4" />
                  Workspace settings
                </button>
              )}
            </div>
          </div>
        </>
      )}

      {/* Create-workspace modal — a real dialog, not a form squeezed into the
          dropdown footer. */}
      {isCreateModalOpen && (
        <div className="dr-modal-scrim fixed inset-0 z-50 flex items-center justify-center p-4">
          <div
            ref={createDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="create-workspace-title"
            tabIndex={-1}
            className="dr-modal w-full max-w-md outline-none"
          >
            <div className="dr-modal-header">
              <h2 id="create-workspace-title" className="dr-modal-title">New workspace</h2>
              <button
                type="button"
                onClick={closeCreateModal}
                disabled={isSubmitting}
                className="dr-modal-close"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleCreateWorkspace}>
              <div className="dr-modal-body">
                <label htmlFor="create-workspace-name" className="dr-field-label">
                  Workspace name
                </label>
                <input
                  id="create-workspace-name"
                  ref={nameInputRef}
                  type="text"
                  placeholder="e.g. Product strategy"
                  value={newWorkspaceName}
                  onChange={(e) => setNewWorkspaceName(e.target.value)}
                  className="dr-input w-full"
                  data-testid="create-workspace-name-input"
                />
                <p className="dr-field-hint">
                  A workspace holds your decision rooms and the people reviewing them.
                </p>
                {createError && (
                  <p className="dr-notice dr-notice-error" role="alert">{createError}</p>
                )}
              </div>

              <div className="dr-modal-footer">
                <button
                  type="button"
                  onClick={closeCreateModal}
                  disabled={isSubmitting}
                  className="dr-btn dr-btn-ghost"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={!newWorkspaceName.trim() || isSubmitting}
                  className="dr-btn dr-btn-primary"
                  data-testid="create-workspace-submit"
                >
                  {isSubmitting ? "Creating…" : "Create workspace"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
