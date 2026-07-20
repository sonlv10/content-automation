-- ContentPilot MVP: Supabase schema and Row Level Security
-- Requires the Supabase-managed auth.users table.

create extension if not exists pgcrypto;

create type public.content_item_status as enum (
  'draft', 'approved', 'rejected', 'publishing', 'verifying',
  'published', 'failed', 'verification_required'
);

create type public.publication_status as enum (
  'queued', 'publishing', 'verifying', 'published',
  'failed', 'verification_required', 'cancelled'
);

create type public.automation_mode as enum (
  'dry_run', 'app_approval', 'browser_approval', 'auto'
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  default_page_id text,
  default_page_name text,
  automation_mode public.automation_mode not null default 'app_approval',
  scheduler_enabled boolean not null default true,
  scheduler_timezone text not null default 'Asia/Bangkok',
  active_provider_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.ai_providers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(trim(name)) > 0),
  kind text not null check (kind in ('openai', 'custom_compatible', 'local')),
  base_url text not null,
  model text not null check (char_length(trim(model)) > 0),
  has_api_key boolean not null default false,
  status text not null default 'configured',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_settings add constraint user_settings_active_provider_fk
  foreign key (active_provider_id) references public.ai_providers(id) on delete set null;

create table public.generations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  prompt text not null check (char_length(trim(prompt)) > 0),
  model text not null,
  requested_count smallint not null check (requested_count between 1 and 10),
  created_at timestamptz not null default now()
);

create table public.content_items (
  id uuid primary key default gen_random_uuid(),
  generation_id uuid not null references public.generations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  original_content text not null check (char_length(trim(original_content)) > 0),
  current_content text not null check (char_length(trim(current_content)) > 0),
  hashtags text[] not null default '{}',
  status public.content_item_status not null default 'draft',
  queue_order bigint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  published_at timestamptz
);

create table public.facebook_connections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  local_profile_id text not null,
  account_name text,
  page_id text,
  page_name text,
  status text not null default 'disconnected' check (status in ('disconnected', 'connected', 'manual_action_required', 'error')),
  is_default boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.publications (
  id uuid primary key default gen_random_uuid(),
  content_item_id uuid not null references public.content_items(id) on delete restrict,
  user_id uuid not null references auth.users(id) on delete cascade,
  target_page_id text not null,
  target_page_name text,
  mode public.automation_mode not null,
  status public.publication_status not null default 'queued',
  attempt_count smallint not null default 0 check (attempt_count between 0 and 3),
  published_url text,
  published_external_id text,
  error_code text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  started_at timestamptz,
  completed_at timestamptz
);

create table public.automation_hosts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  host_id text not null,
  lease_expires_at timestamptz not null,
  last_heartbeat_at timestamptz not null default now(),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.automation_runs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  publication_id uuid references public.publications(id) on delete set null,
  host_id text not null,
  action_summary jsonb not null default '[]'::jsonb,
  error_code text,
  error_message text,
  local_screenshot_refs text[] not null default '{}',
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create index generations_user_created_idx on public.generations(user_id, created_at desc);
create index content_items_user_status_queue_idx on public.content_items(user_id, status, queue_order nulls last);
create index publications_user_status_idx on public.publications(user_id, status, created_at desc);
create index automation_runs_user_created_idx on public.automation_runs(user_id, created_at desc);
create unique index facebook_connections_one_default_idx on public.facebook_connections(user_id) where is_default;
create unique index publications_one_active_per_item_idx on public.publications(content_item_id)
  where status in ('queued', 'publishing', 'verifying', 'verification_required');

-- Keep updated_at consistent without trusting the client.
create or replace function public.set_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
declare t text;
begin
  foreach t in array array['profiles','user_settings','content_items','facebook_connections','publications','automation_hosts'] loop
    execute format('create trigger %I_updated_at before update on public.%I for each row execute function public.set_updated_at()', t, t);
  end loop;
end $$;

-- Create a profile/settings row for new Auth users.
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.user_settings (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.ai_providers enable row level security;
alter table public.generations enable row level security;
alter table public.content_items enable row level security;
alter table public.facebook_connections enable row level security;
alter table public.publications enable row level security;
alter table public.automation_hosts enable row level security;
alter table public.automation_runs enable row level security;

create policy profiles_owner on public.profiles for all using (id = auth.uid()) with check (id = auth.uid());
create policy user_settings_owner on public.user_settings for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy ai_providers_owner on public.ai_providers for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy generations_owner on public.generations for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy content_items_owner on public.content_items for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy facebook_connections_owner on public.facebook_connections for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy publications_owner on public.publications for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy automation_hosts_owner on public.automation_hosts for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy automation_runs_owner on public.automation_runs for all using (user_id = auth.uid()) with check (user_id = auth.uid());
