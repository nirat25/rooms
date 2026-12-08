/** Identity, role and capability contracts. Framework-free; storage adapters live elsewhere. */

export type AccountId = string;
export type WorkspaceId = string;
export type DocumentId = string;

/** A username is mutable display/login data. It is never an authorization key. */
export interface Account {
  id: AccountId;
  username: string;
  normalizedUsername: string;
  /** Intentionally server-only; never include this field in a session. */
  passwordHash: string;
  createdAt: string;
  updatedAt: string;
}

export interface SessionIdentity {
  accountId: AccountId;
  username: string;
}

export type RoomRole = "viewer" | "commenter" | "collaborator" | "owner";
export type WorkspaceRole = "member" | "owner";

export interface RoomMembership {
  documentId: DocumentId;
  accountId: AccountId;
  role: RoomRole;
  createdAt: string;
}

export interface WorkspaceMembership {
  workspaceId: WorkspaceId;
  accountId: AccountId;
  role: WorkspaceRole;
  createdAt: string;
}

export type Capability =
  | "room.read"
  | "agent.ask"
  | "comment.create"
  | "comment.reply"
  | "verdict.set_self"
  | "comment.resolve"
  | "comment.reopen"
  | "room.edit"
  | "version.create"
  | "version.regenerate"
  | "source.lock"
  | "agent.export"
  | "version.publish"
  | "member.manage"
  | "room.archive"
  | "ownership.transfer"
  | "outcome.read"
  | "risk.disposition_manage"
  | "decision.outcome_manage"
  | "workspace.create_document"
  | "workspace.member_manage";

/** Extra server-derived facts needed for ownership-sensitive commands. */
export interface AuthorizationContext {
  /** Required only for comment resolve/reopen. Never accepted from the client. */
  threadAuthorAccountId?: AccountId;
  /** Required for workspace operations; room roles never grant them. */
  workspaceOwnerAccountId?: AccountId;
}

export interface AuthorizationSubject {
  accountId: AccountId;
}

export interface AuthorizationResource {
  documentId?: DocumentId;
  workspaceId?: WorkspaceId;
  roomRole?: unknown;
  workspaceRole?: unknown;
}
