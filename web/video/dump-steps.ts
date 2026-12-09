/** Prints each app's connect steps (from the app's own source) as JSON, so the step cards never drift from the Connect page. */
import { CONNECT_APPS } from "../src/lib/mcp-config";

const address = `${process.env.VIDEO_BASE ?? "http://localhost:3300"}/api/mcp`;
console.log(JSON.stringify(Object.fromEntries(CONNECT_APPS.map((a) => [a.vendor, { name: a.name, sub: a.sub, steps: a.steps(address) }]))));
