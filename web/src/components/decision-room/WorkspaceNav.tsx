"use client";

/**
 * WorkspaceNav (ROOM-002) — the left nav content: workspace selector, document
 * search, document list (+ convert button), user footer (logout + restart
 * tour). Moved out of DecisionRoomApp's old `<aside>` and restyled LIGHT (the
 * old slate-900 aside violated the tenets for new UI — brief §11 C1). Behavior
 * is unchanged; the `tour-sidebar` id stays on the wrapping `<aside>` in
 * DecisionRoomLayout, not here (this component is the aside's CONTENT).
 *
 * Presentational only: props in, callbacks out. `WorkspaceSelector` is reused
 * as-is (it fetches its own workspace list internally, unchanged pre-existing
 * behavior).
 */

import { FileText, HelpCircle, LayoutGrid, LogOut, Plus } from "lucide-react";
import WorkspaceSelector from "@/components/WorkspaceSelector";
import { productCopy } from "@/product-copy";
import "@/app/decision-room.css";

export interface WorkspaceNavDocument {
  id: string;
  title: string;
}

export interface WorkspaceNavProps {
  activeWorkspaceId: string | null;
  onSelectWorkspace: (id: string) => void;
  onOpenWorkspaceSettings: () => void;
  searchTerm: string;
  onSearchTermChange: (value: string) => void;
  documents: WorkspaceNavDocument[];
  activeDocumentId: string | null;
  onSelectDocument: (id: string) => void;
  canCreateDoc: boolean;
  onOpenConvertModal: () => void;
  onOpenOverview: () => void;
  isOverviewActive: boolean;
  currentUser: { name: string; role: string } | null;
  onLogout: () => void;
  onRestartTour: () => void;
}

export default function WorkspaceNav({
  activeWorkspaceId,
  onSelectWorkspace,
  onOpenWorkspaceSettings,
  searchTerm,
  onSearchTermChange,
  documents,
  activeDocumentId,
  onSelectDocument,
  canCreateDoc,
  onOpenConvertModal,
  onOpenOverview,
  isOverviewActive,
  currentUser,
  onLogout,
  onRestartTour,
}: WorkspaceNavProps) {
  const filteredDocuments = documents.filter((doc) =>
    doc.title.toLowerCase().includes(searchTerm.toLowerCase())
  );

  return (
    <div className="dr-nav">
      <div className="dr-nav-brand">
        <div className="dr-nav-brand-mark">VC</div>
        <div>
          <p className="dr-nav-brand-title">{productCopy.productName}</p>
          <span className="dr-nav-brand-sub">{productCopy.category}</span>
        </div>
      </div>

      <div className="dr-nav-section">
        <WorkspaceSelector
          activeWorkspaceId={activeWorkspaceId}
          onSelectWorkspace={onSelectWorkspace}
          onOpenSettings={onOpenWorkspaceSettings}
        />
      </div>

      <div className="dr-nav-section">
        <button
          type="button"
          onClick={onOpenOverview}
          className={`dr-nav-overview-btn ${isOverviewActive ? "dr-nav-overview-btn-active" : ""}`}
          data-testid="all-rooms-btn"
        >
          <LayoutGrid size={15} />
          <span>All rooms</span>
        </button>

        <input
          type="text"
          placeholder="Search documents..."
          value={searchTerm}
          onChange={(e) => onSearchTermChange(e.target.value)}
          className="dr-nav-search"
          style={{ marginTop: 8 }}
        />
      </div>

      <div className="dr-nav-doclist">
        <div className="dr-nav-doclist-header">
          <span>Documents</span>
          {canCreateDoc && (
            <button
              onClick={onOpenConvertModal}
              className="dr-nav-icon-btn"
              title="Convert document"
              data-testid="create-new-doc-btn"
            >
              <Plus size={14} />
            </button>
          )}
        </div>

        <div className="dr-nav-doclist-items">
          {filteredDocuments.map((doc) => {
            const isActive = doc.id === activeDocumentId;
            return (
              <button
                key={doc.id}
                onClick={() => onSelectDocument(doc.id)}
                className={`dr-nav-doc-row ${isActive ? "dr-nav-doc-row-active" : ""}`}
              >
                <FileText size={15} />
                <span className="dr-nav-doc-name">{doc.title}</span>
              </button>
            );
          })}
          {filteredDocuments.length === 0 && (
            <p className="dr-empty text-center py-4">
              {searchTerm.trim()
                ? "No documents match your search."
                : "No documents yet."}
            </p>
          )}
        </div>
      </div>

      <div className="dr-nav-footer">
        {currentUser && (
          <div className="dr-nav-user">
            <div className="dr-nav-avatar">{currentUser.name[0]}</div>
            <div className="dr-nav-user-meta">
              <p className="dr-nav-user-name">{currentUser.name}</p>
              <p className="dr-nav-user-role">{currentUser.role}</p>
            </div>
            <button
              onClick={onLogout}
              className="dr-nav-icon-btn"
              title="Log out"
            >
              <LogOut size={14} />
            </button>
          </div>
        )}

        <button onClick={onRestartTour} className="dr-nav-tour-btn">
          <HelpCircle size={14} />
          <span>Restart tour</span>
        </button>
      </div>
    </div>
  );
}
