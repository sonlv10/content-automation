-- Add AI provider profiles to existing ContentPilot installations.
-- Safe to apply after the initial schema migration.

create table if not exists public.ai_providers (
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

alter table public.user_settings
  add column if not exists active_provider_id uuid;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'user_settings_active_provider_fk'
      AND conrelid = 'public.user_settings'::regclass
  ) THEN
    ALTER TABLE public.user_settings
      ADD CONSTRAINT user_settings_active_provider_fk
      FOREIGN KEY (active_provider_id)
      REFERENCES public.ai_providers(id)
      ON DELETE SET NULL;
  END IF;
END $$;

alter table public.ai_providers enable row level security;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'ai_providers'
      AND policyname = 'ai_providers_owner'
  ) THEN
    CREATE POLICY ai_providers_owner ON public.ai_providers
      FOR ALL USING (user_id = auth.uid())
      WITH CHECK (user_id = auth.uid());
  END IF;
END $$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_trigger
    WHERE tgname = 'ai_providers_updated_at'
      AND tgrelid = 'public.ai_providers'::regclass
  ) THEN
    CREATE TRIGGER ai_providers_updated_at
      BEFORE UPDATE ON public.ai_providers
      FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();
  END IF;
END $$;
