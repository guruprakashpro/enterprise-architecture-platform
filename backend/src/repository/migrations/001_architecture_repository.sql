-- Architecture Repository + audit log schema (PostgreSQL).
-- Versioned, append-only: a row is never updated in place; each change is a new
-- version, giving full history and revert. Run once against your database.

CREATE TABLE IF NOT EXISTS architecture_override (
  source_id   text        NOT NULL,
  version     integer     NOT NULL,
  value       jsonb       NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  text        NOT NULL DEFAULT 'system',
  PRIMARY KEY (source_id, version)
);

CREATE TABLE IF NOT EXISTS architecture_page (
  route       text        NOT NULL,
  version     integer     NOT NULL,
  value       jsonb       NOT NULL,
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  text        NOT NULL DEFAULT 'system',
  PRIMARY KEY (route, version)
);

CREATE TABLE IF NOT EXISTS audit_log (
  id       uuid        PRIMARY KEY,
  at       timestamptz NOT NULL DEFAULT now(),
  actor    text        NOT NULL,
  action   text        NOT NULL,
  target   text        NOT NULL,
  details  jsonb
);

CREATE INDEX IF NOT EXISTS audit_log_target_idx ON audit_log (target);
CREATE INDEX IF NOT EXISTS audit_log_at_idx     ON audit_log (at DESC);
