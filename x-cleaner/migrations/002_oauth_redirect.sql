alter table oauth_states
  add column if not exists redirect_uri text;
