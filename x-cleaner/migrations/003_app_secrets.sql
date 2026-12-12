create table if not exists app_secrets (
  id text primary key,
  ciphertext text not null,
  iv text not null,
  tag text not null,
  meta jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists app_settings (
  id text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
