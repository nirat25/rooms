import { describe, expect, it } from "vitest";

// Vite's glob import reads the source text without any Node API in this file.
const sources = (import.meta as unknown as {
  glob: (p: string, o: object) => Record<string, string>;
}).glob("../src/**/*.ts", { query: "?raw", import: "default", eager: true });

describe("portability: Web-standard APIs only (Node 22+ and Cloudflare Workers)", () => {
  it("finds the source files", () => {
    expect(Object.keys(sources).length).toBeGreaterThan(10);
  });

  it("uses no node:* imports, Node built-ins, Buffer or process", () => {
    const banned: Array<[RegExp, string]> = [
      [/from\s+["']node:/, "node: import"],
      [/from\s+["'](fs|path|os|crypto|stream|util|buffer|child_process|http|https|net|url)(\/[^"']*)?["']/, "Node built-in import"],
      [/\brequire\s*\(/, "require()"],
      [/\bBuffer\b/, "Buffer"],
      [/\bprocess\.(env|cwd|argv|platform|nextTick)/, "process"],
      [/\b__dirname\b|\b__filename\b/, "CommonJS path globals"],
    ];
    const hits: string[] = [];
    for (const [file, text] of Object.entries(sources)) {
      // Ignore comments so docs can mention these words.
      const code = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
      for (const [re, label] of banned) if (re.test(code)) hits.push(`${file}: ${label}`);
    }
    expect(hits).toEqual([]);
  });

  it("imports only zod and (in testing/) vitest from outside the package", () => {
    const external = new Set<string>();
    for (const text of Object.values(sources)) {
      const code = text.replace(/\/\*[\s\S]*?\*\//g, "");
      for (const m of code.matchAll(/from\s+["']([^."'][^"']*)["']/g)) external.add(m[1]!);
    }
    expect([...external].sort()).toEqual(["vitest", "zod"]);
  });
});
