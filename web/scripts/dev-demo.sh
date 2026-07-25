#!/usr/bin/env bash
#
# dev-demo.sh — one-time setup for a reusable, zero-token demo store.
#
# Seeds demo accounts + a PRE-CONVERTED semantic decision room (the new tabbed
# UI) and a legacy document into a stable JSON store outside the repo, so you
# can log in and test commenting/review without ever calling the LLM.
#
# Usage:   bash web/scripts/dev-demo.sh
# Then:    COLLAB_JSON_DB_PATH="$HOME/viscollab-data/state.json" npm run dev
#          (or add that COLLAB_JSON_DB_PATH line to web/.env.local once — see below)
#
# Logins (all password: phase9-e2e-password):
#   owner        — full rights (comment, edit, publish)
#   collaborator — edit + comment
#   commenter    — comment only
#   viewer       — read-only (to test the restricted view)
#
set -euo pipefail

cd "$(dirname "$0")/.."   # -> web/

STORE="$HOME/viscollab-data/state.json"
# NOTE: must be /tmp (not $TMPDIR). The seed validates the *real* path, and on
# macOS $TMPDIR lives under /var/folders → /private/var/folders, which isn't on
# the seed's temp allowlist. /tmp resolves to /private/tmp, which IS allowed.
SEED_DIR="/tmp/viscollab-seed"

rm -rf "$SEED_DIR"
mkdir -p "$SEED_DIR" "$(dirname "$STORE")"

echo "Seeding demo data…"
E2E_MODE=true \
  E2E_OUTPUT_DIR="$SEED_DIR" \
  COLLAB_JSON_DB_PATH="$SEED_DIR/state.json" \
  npm run e2e:seed

cp "$SEED_DIR/state.json" "$STORE"

cat <<EOF

✓ Demo store ready:  $STORE

  Log in as one of:  owner · collaborator · commenter · viewer
  Password:          phase9-e2e-password

  Start dev pointed at it:
    COLLAB_JSON_DB_PATH="$STORE" npm run dev

  To skip the prefix every time, add this line to web/.env.local:
    COLLAB_JSON_DB_PATH=$STORE

  Open the "Phase 9 E2E workspace" → the semantic room renders the new
  tabbed decision-room UI. Sign in as commenter (or owner) to add comments;
  sign in as viewer to see the read-only view.
EOF
