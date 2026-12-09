"use server";

import { loadMessages } from "@/server/views";
import type { MessagesData, MessagesQuery } from "@/server/view-types";

/** One page of messages for the Messages view (search, filter, jump, older and newer pages). Null without access. */
export async function fetchMessagesAction(team: string, room: string, query: MessagesQuery): Promise<MessagesData | null> {
  return loadMessages(team, room, query);
}
