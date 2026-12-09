import type { Author, Item, Link, Room, Store } from "@rooms/core";

/** What `room_ask` gives the injected answerer. */
export interface AskRequest {
  question: string;
  room: Pick<Room, "id" | "name" | "slug">;
  /** Every item of the room. Texts are data written by people and AIs. */
  items: Item[];
  links: Link[];
  /** Human refs by item id (T-3, D-1, evidence:ID), for citing. */
  refs: Record<string, string>;
  asker: Author;
}

export interface AskAnswer {
  answer: string;
  /** Item refs the answer relies on, as in `refs`. Unknown refs are dropped. */
  cited: string[];
}

/** Injected by the web app. This package never calls an LLM itself. */
export type AskFn = (request: AskRequest) => Promise<AskAnswer>;

export interface McpHandlerDeps {
  store: Store;
  /** ISO clock. Default: system time. */
  now?: () => string;
  ask?: AskFn;
  /** Public origin of the web app, for room links in `room_list`. For example "https://rooms.example.com". */
  baseUrl?: string;
  /** Canonical URL of this endpoint, the OAuth audience. Default: `<origin of baseUrl or request>/api/mcp`. */
  resourceUrl?: string;
}
