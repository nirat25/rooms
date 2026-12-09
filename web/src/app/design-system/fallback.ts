// Gallery only. With ?fallback=1 the page makes WebGL unavailable before any glass surface mounts,
// so the kit shows its plain CSS look. Evaluated once, on the client, when the gallery loads.
export function forceCssFallbackIfAsked(): boolean {
  if (typeof window === "undefined") return false;
  if (new URLSearchParams(window.location.search).get("fallback") !== "1") return false;
  const original = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
    if (type === "webgl2" || type === "webgl" || type === "experimental-webgl") return null;
    return (original as (...a: unknown[]) => unknown).call(this, type, ...rest);
  } as typeof original;
  return true;
}
