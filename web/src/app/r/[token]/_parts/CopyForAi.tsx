"use client";

import { useSyncExternalStore } from "react";
import { CopyButton } from "@/ui";

const subscribe = () => () => {};

function markdownAddress(): string {
  const url = new URL(window.location.href);
  url.search = "?format=md";
  url.hash = "";
  return url.toString();
}

/** Copies this page's address with ?format=md, so an AI reads the Markdown. */
export function CopyForAi() {
  const url = useSyncExternalStore(subscribe, markdownAddress, () => "");
  return <CopyButton text={url} label="Copy link for your AI" />;
}
