"use client";

import { useEffect, useState } from "react";
import { Check } from "@/ui";

/** A check that draws as it appears, for a moment that has just happened. */
export function DrawnCheck({ size }: { size?: number }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setOn(true));
    return () => cancelAnimationFrame(frame);
  }, []);
  return <Check on={on} size={size} />;
}
