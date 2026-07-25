"use client";

/**
 * EmptyState (ROOM-004) — shown when the active workspace has zero documents.
 * Copy is EXACT per brief §10 vocabulary: "Import your first strategy memo."
 */

import { FileUp } from "lucide-react";
import "@/app/decision-room.css";

export interface EmptyStateProps {
  onImport: () => void;
}

export default function EmptyState({ onImport }: EmptyStateProps) {
  return (
    <div className="dr-empty-state">
      <div className="dr-empty-state-icon">
        <FileUp size={20} />
      </div>
      <div className="max-w-[38ch]">
        <p className="dr-empty-state-copy">Import your first strategy memo.</p>
        <p className="text-[13px] text-slate-500 mt-1">
          It becomes a visual decision room your team can review.
        </p>
      </div>
      <button
        type="button"
        onClick={onImport}
        className="dr-btn dr-btn-primary"
        data-testid="empty-state-import-btn"
      >
        Import document
      </button>
    </div>
  );
}
