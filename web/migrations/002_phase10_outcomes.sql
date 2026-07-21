-- Phase 10 explicit outcomes. Applied only by the migration CLI; never by requests.

ALTER TYPE invitation_status ADD VALUE IF NOT EXISTS 'declined';

DO $$ BEGIN
  CREATE TYPE decision_outcome_status AS ENUM ('open', 'decided');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE decision_outcome_event_type AS ENUM ('decided', 'relitigated');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE relitigation_reason AS ENUM ('new_evidence', 'assumption_failed', 'execution_change', 'stakeholder_disagreement', 'other');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  CREATE TYPE risk_disposition AS ENUM ('open', 'mitigated', 'accepted');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE TABLE IF NOT EXISTS decision_outcomes (
  document_id UUID PRIMARY KEY REFERENCES documents(id) ON DELETE CASCADE,
  status decision_outcome_status NOT NULL DEFAULT 'open',
  started_at TIMESTAMPTZ,
  first_decided_at TIMESTAMPTZ,
  current_decided_at TIMESTAMPTZ,
  updated_by_account_id UUID REFERENCES accounts(id) ON DELETE RESTRICT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((status = 'decided') = (started_at IS NOT NULL AND first_decided_at IS NOT NULL AND current_decided_at IS NOT NULL)),
  CHECK (first_decided_at IS NULL OR started_at IS NOT NULL),
  CHECK (first_decided_at IS NULL OR first_decided_at >= started_at),
  CHECK (current_decided_at IS NULL OR first_decided_at IS NULL OR current_decided_at >= first_decided_at)
);

CREATE TABLE IF NOT EXISTS decision_outcome_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  event_type decision_outcome_event_type NOT NULL,
  reason relitigation_reason,
  actor_account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  occurred_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK ((event_type = 'relitigated') = (reason IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS decision_outcome_events_document_occurred_idx ON decision_outcome_events (document_id, occurred_at, id);

CREATE TABLE IF NOT EXISTS risk_dispositions (
  document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
  semantic_node_id TEXT NOT NULL CHECK (length(semantic_node_id) BETWEEN 1 AND 512),
  disposition risk_disposition NOT NULL DEFAULT 'open',
  updated_by_account_id UUID NOT NULL REFERENCES accounts(id) ON DELETE RESTRICT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (document_id, semantic_node_id)
);

-- Backfill only an observable first-Live start. Never invent a decision, risk disposition,
-- or relitigation event. Legacy rooms are deliberately excluded.
INSERT INTO decision_outcomes (document_id, status, started_at, updated_at)
SELECT d.id, 'open'::decision_outcome_status, MIN(v.published_at), now()
FROM documents d
JOIN document_versions v ON v.document_id = d.id AND v.published_at IS NOT NULL
WHERE d.kind = 'decision_room'::document_kind
GROUP BY d.id
ON CONFLICT (document_id) DO NOTHING;
