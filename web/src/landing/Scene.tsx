"use client";

import { useEffect } from "react";
import { initScene } from "./sceneEngine";

/** Starts the scroll scene on the landing markup. Renders nothing itself. */
export function Scene() {
  useEffect(() => initScene(), []);
  return null;
}
