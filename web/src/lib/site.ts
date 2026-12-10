/** Public-site constants and the switch for the public-site parts. */

export const REPO_URL = "https://github.com/nirat25/rooms";
export const LICENSE_NAME = "AGPLv3";

/** The self-host commands shown on the landing page and in the docs, one per line. */
export const SELF_HOST_COMMANDS = ["git clone https://github.com/nirat25/rooms", "cd rooms && docker compose up"] as const;

/**
 * True when ROOMS_PUBLIC_SITE=1. Turns on the landing page at "/", the Cloud waitlist form and the demo room.
 * A normal self-hosted team instance leaves it unset.
 */
export function isPublicSite(): boolean {
  return process.env.ROOMS_PUBLIC_SITE === "1";
}
