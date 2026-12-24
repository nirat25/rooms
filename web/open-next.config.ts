import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

// Prerendered pages are served from static assets: free, read-only, no R2 bucket.
// The app uses no time-based or on-demand revalidation of prerendered pages.
export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
});
