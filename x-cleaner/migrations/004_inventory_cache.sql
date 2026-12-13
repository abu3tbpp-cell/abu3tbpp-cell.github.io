create table if not exists inventory_cache (
  viewer_sub text primary key,
  payload jsonb not null,
  item_count integer not null default 0,
  fetched_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
