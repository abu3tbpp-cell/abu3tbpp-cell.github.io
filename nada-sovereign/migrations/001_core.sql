-- NADA SOVEREIGN ∞ core schema
create table if not exists schema_migrations (
  name text primary key,
  applied_at timestamptz not null default now()
);

create table if not exists system_state (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists audit_logs (
  id bigserial primary key,
  owner_sub text not null,
  actor_sub text not null,
  action text not null,
  module_id text,
  severity text not null default 'info',
  details jsonb not null default '{}'::jsonb,
  evidence jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists audit_logs_owner_created_idx on audit_logs (owner_sub, created_at desc);

create table if not exists tasks (
  id uuid primary key,
  owner_sub text not null,
  title text not null,
  description text not null default '',
  module_id text,
  status text not null default 'queued',
  priority integer not null default 50,
  risk_level text not null default 'low',
  requires_approval boolean not null default false,
  approval_status text not null default 'none',
  depends_on uuid[] not null default '{}',
  payload jsonb not null default '{}'::jsonb,
  result jsonb not null default '{}'::jsonb,
  evidence jsonb not null default '{}'::jsonb,
  error_message text,
  attempts integer not null default 0,
  max_attempts integer not null default 3,
  scheduled_at timestamptz,
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tasks_owner_status_idx on tasks (owner_sub, status, priority desc);
create unique index if not exists tasks_owner_title_active_uidx
  on tasks (owner_sub, title)
  where status in ('queued', 'running', 'awaiting_approval', 'blocked');

create table if not exists approvals (
  id uuid primary key,
  owner_sub text not null,
  task_id uuid references tasks(id) on delete cascade,
  action_type text not null,
  title text not null,
  summary text not null default '',
  status text not null default 'pending',
  risk_level text not null default 'high',
  requested_by text not null,
  decided_by text,
  decision_note text,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  decided_at timestamptz
);

create index if not exists approvals_owner_status_idx on approvals (owner_sub, status, created_at desc);

create table if not exists execution_logs (
  id bigserial primary key,
  owner_sub text not null,
  task_id uuid references tasks(id) on delete set null,
  command text,
  level text not null default 'info',
  message text not null,
  data jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index if not exists execution_logs_owner_created_idx on execution_logs (owner_sub, created_at desc);

create table if not exists modules_runtime (
  module_id text primary key,
  enabled boolean not null default true,
  status text not null default 'ready',
  requirements jsonb not null default '[]'::jsonb,
  last_scan_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists integrations (
  id text primary key,
  owner_sub text not null,
  name text not null,
  category text not null,
  status text not null default 'disabled',
  required_secrets text[] not null default '{}',
  configured_secrets text[] not null default '{}',
  capabilities text[] not null default '{}',
  notes text not null default '',
  last_checked_at timestamptz,
  metadata jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create unique index if not exists integrations_owner_id_uidx on integrations (owner_sub, id);

create table if not exists government_cases (
  id uuid primary key,
  owner_sub text not null,
  agency text not null,
  reference_code text not null,
  title text not null,
  status text not null default 'tracked',
  notes text not null default '',
  private boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists government_cases_owner_ref_uidx
  on government_cases (owner_sub, agency, reference_code);

create table if not exists spl_addresses (
  id uuid primary key,
  owner_sub text not null,
  reference_code text not null,
  label text not null default '',
  status text not null default 'tracked',
  notes text not null default '',
  private boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists spl_addresses_owner_ref_uidx
  on spl_addresses (owner_sub, reference_code);

create table if not exists heritage_entries (
  id uuid primary key,
  owner_sub text not null,
  category text not null,
  title text not null,
  body text not null default '',
  location text,
  source_url text,
  private boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists documents (
  id uuid primary key,
  owner_sub text not null,
  title text not null,
  category text not null default 'general',
  storage_ref text,
  checksum text,
  private boolean not null default true,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists reports (
  id uuid primary key,
  owner_sub text not null,
  title text not null,
  report_type text not null,
  content jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists backups (
  id uuid primary key,
  owner_sub text not null,
  label text not null,
  status text not null default 'completed',
  snapshot jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists notifications (
  id uuid primary key,
  owner_sub text not null,
  channel text not null default 'system',
  title text not null,
  body text not null default '',
  severity text not null default 'info',
  filtered boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
