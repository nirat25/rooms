"use client";

import React, { useState } from "react";
import { X, Sparkles, Loader2, Check, XCircle } from "lucide-react";
import DiffMatchPatch from "diff-match-patch";

export interface SurgicalEditSandboxProps {
  sectionId: string;
  originalHtml: string;
  isOpen: boolean;
  onClose: () => void;
  onCommit: (newHtml: string) => void;
}

export default function SurgicalEditSandbox({
  sectionId,
  originalHtml,
  isOpen,
  onClose,
  onCommit,
}: SurgicalEditSandboxProps) {
  const [prompt, setPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [newHtml, setNewHtml] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleGenerate = async () => {
    if (!prompt.trim()) return;
    setIsGenerating(true);
    setError(null);

    try {
      const res = await fetch("/api/collab/edit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sectionId, prompt, originalHtml }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || "Failed to generate edit");
      }

      const data = await res.json();
      setNewHtml(data.newHtml);
    } catch (err: any) {
      setError(err.message || "An error occurred");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleAccept = () => {
    if (newHtml) {
      onCommit(newHtml);
      onClose();
    }
  };

  const handleReject = () => {
    setNewHtml(null);
    setPrompt("");
  };

  const renderDiff = () => {
    if (!newHtml) return null;
    const dmp = new DiffMatchPatch();
    const diffs = dmp.diff_main(originalHtml, newHtml);
    dmp.diff_cleanupSemantic(diffs);

    return (
      <div
        className="text-sm whitespace-pre-wrap break-words max-h-64 overflow-y-auto"
        style={{
          fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
          padding: "16px",
          background: "var(--dr-canvas, #f8fafc)",
          border: "1px solid var(--dr-hairline, #e2e8f0)",
          borderRadius: "var(--dr-radius-sm, 8px)",
          color: "var(--dr-ink-soft, #334155)",
        }}
      >
        {diffs.map((part, index) => {
          const type = part[0];
          const text = part[1];
          if (type === 1) {
            // insertion
            return (
              <span key={index} style={{ background: "var(--dr-pos-soft, #f0fdf4)", color: "var(--dr-pos, #15803d)" }}>
                {text}
              </span>
            );
          }
          if (type === -1) {
            // deletion
            return (
              <span key={index} style={{ background: "var(--dr-neg-soft, #fef2f2)", color: "var(--dr-neg, #b91c1c)", textDecoration: "line-through" }}>
                {text}
              </span>
            );
          }
          // unchanged
          return (
            <span key={index} style={{ color: "var(--dr-ink-muted, #64748b)" }}>
              {text}
            </span>
          );
        })}
      </div>
    );
  };

  if (!isOpen) return null;

  return (
    <div className="dr-modal-scrim fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Surgical edit"
        className="dr-modal w-full max-w-2xl overflow-hidden animate-fade-in flex flex-col max-h-[90vh]"
      >
        <div className="dr-modal-header">
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5" style={{ color: "var(--dr-accent, #4338ca)" }} />
            <h2 className="dr-modal-title">Surgical edit</h2>
          </div>
          <button onClick={onClose} className="dr-modal-close" aria-label="Close surgical edit">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="dr-modal-body flex-1 flex flex-col gap-5">
          {!newHtml ? (
            <>
              <div className="flex flex-col gap-2">
                <span className="dr-field-label" style={{ marginBottom: 0 }}>Context — section {sectionId}</span>
                <div
                  className="text-sm max-h-40 overflow-y-auto"
                  style={{
                    padding: "16px",
                    background: "var(--dr-canvas, #f8fafc)",
                    border: "1px solid var(--dr-hairline, #e2e8f0)",
                    borderRadius: "var(--dr-radius-sm, 8px)",
                    color: "var(--dr-ink-soft, #334155)",
                    opacity: 0.85,
                  }}
                >
                  <div dangerouslySetInnerHTML={{ __html: originalHtml }} />
                </div>
              </div>

              <div className="flex flex-col gap-2">
                <label className="dr-field-label" style={{ marginBottom: 0 }}>Instructions</label>
                <textarea
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  placeholder="e.g. make this section more concise and professional"
                  className="dr-textarea"
                  style={{ minHeight: "100px" }}
                />
              </div>

              {error && (
                <div data-testid="sandbox-error-message" className="dr-notice dr-notice-error">
                  {error}
                </div>
              )}

              <div className="dr-modal-footer" style={{ margin: "0 -20px -20px", padding: "14px 20px" }}>
                <button onClick={onClose} className="dr-btn dr-btn-secondary">
                  Cancel
                </button>
                <button
                  onClick={handleGenerate}
                  disabled={isGenerating || !prompt.trim()}
                  className="dr-btn dr-btn-primary"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Generating…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Generate edit
                    </>
                  )}
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <span className="dr-field-label" style={{ marginBottom: 0 }}>Diff preview</span>
                  <span className="dr-comment-badge dr-comment-badge-question">Review changes</span>
                </div>
                {renderDiff()}
              </div>

              <div className="dr-modal-footer" style={{ margin: "0 -20px -20px", padding: "14px 20px" }}>
                <button onClick={handleReject} className="dr-btn dr-btn-secondary">
                  <XCircle className="w-4 h-4" />
                  Reject
                </button>
                <button onClick={handleAccept} className="dr-btn dr-btn-primary">
                  <Check className="w-4 h-4" />
                  Accept edit
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
