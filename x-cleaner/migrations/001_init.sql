create table if not exists oauth_states (
  state text primary key,
  viewer_sub text not null,
  code_verifier text not null,
  created_at timestamptz not null default now()
);

create table if not exists x_sessions (
  viewer_sub text primary key,
  x_user_id text not null,
  x_username text not null,
  x_name text,
  access_token text not null,
  refresh_token text,
  token_expires_at timestamptz,
  scopes text,
  updated_at timestamptz not null default now()
);

create table if not exists clean_jobs (
  id text primary key,
  viewer_sub text not null,
  mode text not null,
  preview_only boolean not null default true,
  status text not null,
  selected_ids jsonb not null default '[]'::jsonb,
  categories jsonb not null default '{}'::jsonb,
  progress jsonb not null default '{}'::jsonb,
  results jsonb not null default '{}'::jsonb,
  error text,
  confirm_spend boolean not null default false,
  estimated_cost_usd numeric,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists clean_jobs_viewer_idx on clean_jobs (viewer_sub, created_at desc);
