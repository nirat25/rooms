import React, { useState } from "react";
import { List, FileText, MessageSquare, LogOut, Users, UserPlus, MoreHorizontal } from "lucide-react";
import TeamSettingsModal from "./TeamSettingsModal";
import InvitationInbox from "./invitations/InvitationInbox";
import InviteReviewerModal from "./invitations/InviteReviewerModal";
import type { AcceptedInvitationRoom } from "./invitations/InvitationInbox";
import type { DocumentStateV2 } from "htmlcollab-app/persistence";

interface HeaderProps {
  setIsSidebarOpen: (isOpen: boolean) => void;
  documents: { id: string; title: string }[];
  activeDocumentId: string | null;
  documentVersions: { versionNumber: number; html: string; status: "Draft" | "Live"; timestamp: string }[];
  activeVersionNum: number;
  setActiveVersionNum: (num: number) => void;
  currentUser: { name: string; role: "owner" | "collaborator" | "commenter" | "viewer" } | null;
  setIsConvertModalOpen: (isOpen: boolean) => void;
  canConvertDocument: boolean;
  isCommentsOpen: boolean;
  setIsCommentsOpen: (isOpen: boolean) => void;
  handleLogout: () => void;
  activeWorkspaceId: string | null;
  isSemanticRoom: boolean;
  roomRevision: number | null;
  onRoomState: (state: DocumentStateV2) => void;
  onAccessLost: () => void;
  onRefreshRoom: () => Promise<void>;
  onInvitationAccepted: (room: AcceptedInvitationRoom) => Promise<void>;
}

export default function Header({
  setIsSidebarOpen, documents, activeDocumentId, documentVersions,
  activeVersionNum, setActiveVersionNum, currentUser, setIsConvertModalOpen,
  canConvertDocument,
  isCommentsOpen, setIsCommentsOpen, handleLogout, activeWorkspaceId, isSemanticRoom,
  roomRevision, onRoomState, onAccessLost, onRefreshRoom, onInvitationAccepted,
}: HeaderProps) {
  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [isInviteReviewerOpen, setIsInviteReviewerOpen] = useState(false);
  const [isManageMenuOpen, setIsManageMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);

  if (!currentUser) return null;
  return (
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-3 sm:gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="p-1.5 -ml-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors cursor-pointer shrink-0 lg:hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
              title="Open workspace explorer"
            >
              <List className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-semibold tracking-tight text-slate-900 flex items-center gap-2 truncate">
                <FileText className="h-4 w-4 text-slate-400 shrink-0" />
                <span className="truncate">{documents.find((d) => d.id === activeDocumentId)?.title || "Loading document…"}</span>
              </h1>
              <p className="hidden sm:block text-[11px] text-slate-500 font-medium tracking-[0.06em] uppercase">Active document</p>
            </div>
          </div>

        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
          {/* Version selector */}
          <div className="flex items-center gap-1 sm:gap-2 bg-slate-50 rounded-lg p-1 border border-slate-200">
            <span className="hidden sm:inline text-[11px] font-semibold text-slate-500 px-2">Version</span>
            <select
              value={activeVersionNum}
              onChange={(e) => setActiveVersionNum(Number(e.target.value))}
              className="text-[13px] font-medium text-slate-900 bg-white border border-slate-200 rounded-md px-2 sm:px-2.5 py-1 focus:outline-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-indigo-700"
            >
              {documentVersions.map((v) => (
                <option key={v.versionNumber} value={v.versionNumber}>
                  v{v.versionNumber} ({v.status})
                </option>
              ))}
            </select>
          </div>

          {/* Convert document action */}
          {canConvertDocument && (
            <button
              onClick={() => setIsConvertModalOpen(true)}
              title="Convert Document"
              className="flex items-center gap-1.5 bg-indigo-700 hover:bg-indigo-800 text-white font-semibold py-1.5 px-2.5 sm:px-3 rounded-lg text-[13px] transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
            >
              <FileText className="h-4 w-4" />
              <span className="hidden sm:inline">Convert document</span>
            </button>
          )}

          {/* Review is the core collaboration action — always visible. */}
          <button
            onClick={() => setIsCommentsOpen(!isCommentsOpen)}
            aria-expanded={isCommentsOpen}
            aria-controls="tour-right-collab"
            className={`p-2 rounded-lg border transition-colors cursor-pointer flex items-center gap-1.5 text-[13px] font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700 ${isCommentsOpen ? "bg-indigo-700 text-white border-indigo-700" : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"}`}
            title={isSemanticRoom ? "Toggle review" : "Toggle comments"}
          >
            <MessageSquare className="h-4 w-4" />
            <span className="hidden sm:inline">{isSemanticRoom ? "Review" : "Comments"}</span>
          </button>

          {/* Owner room-management actions collapse into one overflow menu so the
              bar stays calm (invite + team settings are occasional, not primary). */}
          {currentUser && currentUser.role === "owner" && (
            <div className="relative">
              <button
                onClick={() => setIsManageMenuOpen((v) => !v)}
                aria-haspopup="menu"
                aria-expanded={isManageMenuOpen}
                title="Manage room"
                className="p-2 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
              >
                <MoreHorizontal className="h-4.5 w-4.5" />
              </button>
              {isManageMenuOpen && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setIsManageMenuOpen(false)} />
                  <div role="menu" className="absolute right-0 top-full mt-2 w-52 bg-white border border-slate-200 rounded-xl shadow-[0_4px_16px_rgba(15,23,42,0.1)] z-50 overflow-hidden p-1">
                    <button
                      role="menuitem"
                      onClick={() => { setIsManageMenuOpen(false); setIsInviteReviewerOpen(true); }}
                      data-testid="invite-reviewer-button"
                      className="w-full text-left flex items-center gap-2 px-3 py-2 rounded-lg text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
                    >
                      <UserPlus className="h-4 w-4 text-slate-400" /> Invite reviewer
                    </button>
                    <button
                      role="menuitem"
                      onClick={() => { setIsManageMenuOpen(false); setIsTeamModalOpen(true); }}
                      data-testid="team-settings-button"
                      className="w-full text-left flex items-center gap-2 px-3 py-2 rounded-lg text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
                    >
                      <Users className="h-4 w-4 text-slate-400" /> Team settings
                    </button>
                  </div>
                </>
              )}
            </div>
          )}

          {/* Account: identity is shown inline (in DOM at all sizes; hidden on
              mobile to avoid overflow) and the avatar opens a menu for log out. */}
          <div className="relative flex items-center gap-2.5">
            <div className="hidden sm:block text-right leading-tight">
              <p className="text-[13px] font-semibold text-slate-900">{currentUser.name}</p>
              <p className="text-[11px] font-medium text-slate-500 capitalize">{currentUser.role}</p>
            </div>
            <button
              onClick={() => setIsUserMenuOpen((v) => !v)}
              aria-haspopup="menu"
              aria-expanded={isUserMenuOpen}
              title={`${currentUser.name} · ${currentUser.role}`}
              className="h-8 w-8 rounded-full bg-indigo-50 text-indigo-700 flex items-center justify-center text-[12px] font-bold uppercase shrink-0 border border-indigo-100 hover:bg-indigo-100 transition-colors cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
            >
              {currentUser.name[0]}
            </button>
            {isUserMenuOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setIsUserMenuOpen(false)} />
                <div role="menu" className="absolute right-0 top-full mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-[0_4px_16px_rgba(15,23,42,0.1)] z-50 overflow-hidden">
                  <div className="px-3 py-3 border-b border-slate-100">
                    <p className="text-[13px] font-semibold text-slate-900 truncate">{currentUser.name}</p>
                    <p className="text-[11px] font-medium text-slate-500 capitalize">{currentUser.role}</p>
                  </div>
                  <div className="p-1">
                    <button
                      role="menuitem"
                      onClick={() => { setIsUserMenuOpen(false); handleLogout(); }}
                      className="w-full text-left flex items-center gap-2 px-3 py-2 rounded-lg text-[13px] font-medium text-slate-700 hover:bg-slate-50 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-700"
                    >
                      <LogOut className="h-4 w-4 text-slate-400" /> Log out
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>

        <TeamSettingsModal 
          isOpen={isTeamModalOpen} 
          onClose={() => setIsTeamModalOpen(false)} 
          activeDocumentId={activeDocumentId}
          activeWorkspaceId={activeWorkspaceId}
          roomRevision={roomRevision}
          onRoomState={onRoomState}
          onAccessLost={onAccessLost}
        />
        <InviteReviewerModal
          isOpen={isInviteReviewerOpen}
          onClose={() => setIsInviteReviewerOpen(false)}
          documentId={activeDocumentId}
          expectedRevision={roomRevision}
          onRoomState={onRoomState}
          onAccessLost={onAccessLost}
          onRevisionConflict={onRefreshRoom}
        />
        <InvitationInbox onAccepted={onInvitationAccepted} />
      </header>
  );
}
