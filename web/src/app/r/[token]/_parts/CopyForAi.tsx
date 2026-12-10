"use client";

import { useEffect, useRef, useState } from "react";

/** Copies this page's address with ?format=md, so an AI reads the Markdown. */
export function CopyForAi() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);
  return (
    <button
      type="button"
      className="rr-btn"
      onClick={() => {
        const url = new URL(window.location.href);
        url.search = "?format=md";
        url.hash = "";
        navigator.clipboard?.writeText(url.toString()).catch(() => {});
        setCopied(true);
        if (timer.current) clearTimeout(timer.current);
        timer.current = setTimeout(() => setCopied(false), 1600);
      }}
    >
      {copied ? "Copied" : "Copy link for your AI"}
    </button>
  );
}
