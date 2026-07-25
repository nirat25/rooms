"use client";

/**
 * RoomsOverview — a single place to see every workspace you're part of and all
 * the rooms inside them, grouped by workspace, clickable to open. Fills the gap
 * where the sidebar only ever showed the ACTIVE workspace's rooms and switching
 * meant hunting through the workspace dropdown.
 *
 * Reads two existing account-scoped endpoints:
 *   GET /api/collab/workspaces      → every workspace the user belongs to
 *   GET /api/collab/documents       → every room the user can access (no
 *                                     workspaceId filter = all of them)
 *
 * Purely presentational otherwise: one callback out (onOpenRoom).
 */

import { useEffect, useMemo, useState } from "react";
import { FileText, Layers, Plus } from "lucide-react";
import "@/app/decision-room.css";

interface OverviewWorkspace {
  id: string;
  name: string;
}

interface OverviewRoom {
  id: string;
  workspaceId: string;
  title: string;
  kind: "legacy" | "decision_room";
}

export interface RoomsOverviewProps {
  activeDocumentId: string | null;
  onOpenRoom: (workspaceId: string, documentId: string) => void;
  onCreateInWorkspace: (workspaceId: string) => void;
}

export default function RoomsOverview({ activeDocumentId, onOpenRoom, onCreateInWorkspace }: RoomsOverviewProps) {
  const [workspaces, setWorkspaces] = useState<OverviewWorkspace[]>([]);
  const [rooms, setRooms] = useState<OverviewRoom[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [wsRes, docRes] = await Promise.all([
          fetch("/api/collab/workspaces"),
          fetch("/api/collab/documents"),
        ]);
        if (!wsRes.ok || !docRes.ok) throw new Error("fetch failed");
        const wsData = await wsRes.json();
        const docData = await docRes.json();
        if (cancelled) return;
        setWorkspaces(Array.isArray(wsData) ? wsData.map((w: { id: string; name: string }) => ({ id: w.id, name: w.name })) : []);
        setRooms(Array.isArray(docData?.documents) ? docData.documents.map((d: OverviewRoom) => ({
          id: d.id, workspaceId: d.workspaceId, title: d.title, kind: d.kind,
        })) : []);
        setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      }
    })();
    return () => { cancelled = true; };
  }, []);

  const roomsByWorkspace = useMemo(() => {
    const map = new Map<string, OverviewRoom[]>();
    for (const room of rooms) {
      const list = map.get(room.workspaceId) ?? [];
      list.push(room);
      map.set(room.workspaceId, list);
    }
    return map;
  }, [rooms]);

  const totalRooms = rooms.length;

  return (
    <div className="dr-overview" data-testid="rooms-overview">
      <div className="dr-overview-head">
        <div>
          <p className="dr-eyebrow">Overview</p>
          <h2 className="dr-overview-title">Your rooms</h2>
        </div>
        {status === "ready" && (
          <span className="dr-overview-count">
            {totalRooms} {totalRooms === 1 ? "room" : "rooms"} across {workspaces.length} {workspaces.length === 1 ? "workspace" : "workspaces"}
          </span>
        )}
      </div>

      {status === "loading" && (
        <div className="dr-overview-grid" aria-hidden="true">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="dr-skeleton dr-skeleton-block" style={{ height: 96 }} />
          ))}
        </div>
      )}

      {status === "error" && (
        <p className="dr-notice dr-notice-error" role="alert">
          Couldn&apos;t load your rooms. Reload the page and try again.
        </p>
      )}

      {status === "ready" && workspaces.length === 0 && (
        <p className="dr-empty">You&apos;re not part of any workspace yet.</p>
      )}

      {status === "ready" && workspaces.map((workspace) => {
        const wsRooms = roomsByWorkspace.get(workspace.id) ?? [];
        return (
          <section key={workspace.id} className="dr-overview-ws">
            <div className="dr-overview-ws-head">
              <div className="dr-overview-ws-name">
                <Layers size={15} />
                <span>{workspace.name}</span>
                <span className="dr-overview-ws-count">{wsRooms.length}</span>
              </div>
              <button
                type="button"
                className="dr-btn dr-btn-ghost dr-btn-sm"
                onClick={() => onCreateInWorkspace(workspace.id)}
              >
                <Plus size={14} /> New room
              </button>
            </div>

            {wsRooms.length === 0 ? (
              <p className="dr-empty" style={{ paddingLeft: 2 }}>No rooms yet.</p>
            ) : (
              <div className="dr-overview-grid">
                {wsRooms.map((room) => (
                  <button
                    key={room.id}
                    type="button"
                    onClick={() => onOpenRoom(room.workspaceId, room.id)}
                    className={`dr-room-card ${room.id === activeDocumentId ? "dr-room-card-active" : ""}`}
                    data-testid="overview-room-card"
                  >
                    <FileText size={16} className="dr-room-card-icon" />
                    <span className="dr-room-card-title">{room.title}</span>
                    <span className="dr-room-card-kind">
                      {room.kind === "decision_room" ? "Decision room" : "Legacy document"}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
