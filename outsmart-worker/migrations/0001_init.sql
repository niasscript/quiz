-- OUT Smart — Powered by NEXT IAS | D1 Schema

CREATE TABLE IF NOT EXISTS groups (
  slug TEXT PRIMARY KEY,
  group_name TEXT NOT NULL,
  primary_college TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'INCOMPLETE',
  member_count INTEGER NOT NULL DEFAULT 1,
  captain_email TEXT NOT NULL,
  created_at TEXT NOT NULL,
  completed_at TEXT NOT NULL DEFAULT '',
  crm_synced TEXT NOT NULL DEFAULT 'PENDING',
  competition_stage TEXT NOT NULL DEFAULT 'Registered',
  phase2_group TEXT NOT NULL DEFAULT '',
  phase1_score REAL
);

CREATE TABLE IF NOT EXISTS members (
  email TEXT PRIMARY KEY,
  group_slug TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  college TEXT NOT NULL,
  course TEXT NOT NULL DEFAULT '',
  stream TEXT NOT NULL,
  year TEXT NOT NULL,
  joined_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_members_group_slug ON members(group_slug);
CREATE INDEX IF NOT EXISTS idx_members_phone ON members(phone);

CREATE TABLE IF NOT EXISTS colleges (
  name TEXT PRIMARY KEY,
  city TEXT NOT NULL DEFAULT ''
);
