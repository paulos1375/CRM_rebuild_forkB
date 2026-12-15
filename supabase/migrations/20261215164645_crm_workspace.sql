-- CRM prototype stores its bounded workspace as one revisioned aggregate.
-- A compare-and-swap updates the record and its timeline in the same transaction.
create function public.crm_valid_independent_reviews(workspace jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select not exists (
    select 1
    from pg_catalog.jsonb_array_elements(coalesce(workspace -> 'processes', '[]'::jsonb)) as p(process)
    cross join pg_catalog.jsonb_array_elements(coalesce(p.process -> 'tasks', '[]'::jsonb)) as t(task)
    where p.process ->> 'status' = 'running'
      and t.task ->> 'status' = 'open'
      and t.task ->> 'independent' = 'true'
      and t.task ->> 'assignee' = p.process ->> 'owner'
  );
$$;

revoke all on function public.crm_valid_independent_reviews(jsonb) from public, anon, authenticated;
grant execute on function public.crm_valid_independent_reviews(jsonb) to service_role;

create table public.crm_workspace (
  id text primary key check (id = 'main'),
  revision bigint not null default 0 check (revision >= 0),
  state jsonb not null check (jsonb_typeof(state) = 'object' and public.crm_valid_independent_reviews(state))
);

create table public.crm_images (
  id text primary key,
  content_type text not null check (content_type in ('image/jpeg', 'image/png', 'image/webp')),
  content text not null check (length(content) <= 2796204),
  created_at timestamptz not null default now()
);

create table public.crm_logo_cache (
  domain text primary key,
  content_type text,
  content text,
  expires_at timestamptz not null
);

alter table public.crm_workspace enable row level security;
alter table public.crm_images enable row level security;
alter table public.crm_logo_cache enable row level security;

revoke all on public.crm_workspace, public.crm_images, public.crm_logo_cache from anon, authenticated;
grant select, insert, update on public.crm_workspace to service_role;
grant select, insert, delete on public.crm_images to service_role;
grant select, insert, update on public.crm_logo_cache to service_role;
