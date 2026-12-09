-- Verdict Live workspace: core schema + Row Level Security.
--
-- Access model
--   * vendors   = signed-in users whose (Google-verified) email is in vendor_allowlist:
--                 read everything, change request status and customer tier.
--   * customers = signed-in users linked to a customers row (customers.user_id),
--                 matched on customers.contact_email at first sign-in:
--                 read only their own customer row, requests and events.
--   * everyone else (anon, or a Google account nobody invited) sees nothing.
--   * Requests are inserted only by web/api/ with the service-role key, after scoring.
--
-- Extension points for later PRs
--   * request_sources is a lookup table: an inbox agent adds ('inbox') with one insert.
--   * requests.channel / external_ref carry the inbound channel and message id.
--   * kb_documents.kind ('article' | 'skill'), version and supersedes_id support
--     versioned KB "skills" without a schema rewrite.

create extension if not exists vector with schema extensions;

-- ---------------------------------------------------------------- lookups
create table if not exists public.request_sources (
  source      text primary key,
  description text not null
);
insert into public.request_sources (source, description) values
  ('seed', 'Synthetic seed data from the committed engine run'),
  ('live', 'Submitted through the customer portal')
on conflict (source) do nothing;

-- ---------------------------------------------------------------- people
create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  email        text,
  display_name text,
  created_at   timestamptz not null default now()
);

create table if not exists public.vendor_allowlist (
  email    text primary key check (email = lower(email)),
  note     text,
  added_at timestamptz not null default now()
);

create table if not exists public.customers (
  id                 text primary key default ('cust_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 8)),
  name               text not null check (length(name) between 1 and 120),
  tier               smallint not null default 5 check (tier between 1 and 10),
  annual_revenue_usd bigint check (annual_revenue_usd is null or annual_revenue_usd >= 0),
  contact_email      text unique check (contact_email is null or contact_email = lower(contact_email)),
  user_id            uuid unique references auth.users (id) on delete set null,
  source             text not null default 'live' check (source in ('seed', 'live')),
  synthetic          boolean not null default false,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);

-- ---------------------------------------------------------------- requests
create table if not exists public.requests (
  id                text primary key default ('lr_' || substr(replace(gen_random_uuid()::text, '-', ''), 1, 10)),
  seq               bigint generated always as identity,
  customer_id       text not null references public.customers (id) on delete cascade,
  subject           text not null check (length(subject) between 1 and 120),
  description       text not null check (length(description) between 1 and 500),
  type              text check (type in ('support', 'bug', 'feature_request', 'billing', 'sales', 'security')),
  source            text not null default 'live' references public.request_sources (source),
  channel           text not null default 'portal',
  external_ref      text,
  synthetic         boolean not null default false,
  status            text not null default 'submitted'
                    check (status in ('submitted', 'under_review', 'planned', 'shipped', 'declined', 'answered')),
  scoring_state     text not null default 'pending' check (scoring_state in ('pending', 'scored', 'kb_covered', 'unavailable')),
  value             smallint check (value between 1 and 10),
  effort            smallint check (effort between 1 and 10),
  risk_score        smallint check (risk_score between 1 and 10),
  owner             text check (owner in ('UI', 'backend', 'sales', 'security', 'self-serve (KB)')),
  reasoning         text,
  kb_match          text,
  kb_match_title    text,
  kb_similarity     real,
  kb_covered        boolean not null default false,
  model             text,
  criteria_hash     text,
  unavailable_reason text,
  reference         jsonb,
  submitted_at      timestamptz not null default now(),
  scored_at         timestamptz,
  status_changed_at timestamptz,
  updated_at        timestamptz not null default now(),
  -- a scored request has all three scores; nothing else may carry a partial score
  constraint scores_complete check (
    (scoring_state = 'scored' and value is not null and effort is not null and risk_score is not null and owner is not null)
    or (scoring_state <> 'scored' and value is null and effort is null and risk_score is null)
  )
);
create index if not exists requests_customer on public.requests (customer_id);
create unique index if not exists requests_seq on public.requests (seq);

create table if not exists public.request_events (
  id         bigint generated always as identity primary key,
  request_id text not null references public.requests (id) on delete cascade,
  status     text not null,
  actor      text not null,
  actor_id   uuid,
  created_at timestamptz not null default now()
);
create index if not exists request_events_request on public.request_events (request_id, created_at);

-- ---------------------------------------------------------------- knowledge base
create table if not exists public.kb_documents (
  id            uuid primary key default gen_random_uuid(),
  slug          text unique,
  title         text not null,
  kind          text not null default 'article' check (kind in ('article', 'skill')),
  source        text not null check (source in ('seed', 'upload')),
  version       integer not null default 1,
  supersedes_id uuid references public.kb_documents (id) on delete set null,
  published     boolean not null default true,
  storage_path  text,
  mime          text,
  char_count    integer not null default 0,
  body          text not null default '',
  created_by    uuid references auth.users (id) on delete set null,
  created_at    timestamptz not null default now()
);

create table if not exists public.kb_chunks (
  id          bigint generated always as identity primary key,
  document_id uuid not null references public.kb_documents (id) on delete cascade,
  chunk_index integer not null,
  content     text not null,
  embedding   extensions.vector(768),
  unique (document_id, chunk_index)
);
create index if not exists kb_chunks_embedding on public.kb_chunks using hnsw (embedding extensions.vector_cosine_ops);

-- ---------------------------------------------------------------- helper functions
create or replace function public.jwt_email() returns text
language sql stable as $$ select lower(coalesce(auth.jwt() ->> 'email', '')) $$;

create or replace function public.is_vendor() returns boolean
language sql stable security definer set search_path = public as $$
  select auth.uid() is not null
     and exists (select 1 from vendor_allowlist where email = public.jwt_email() and public.jwt_email() <> '')
$$;

create or replace function public.my_customer_ids() returns setof text
language sql stable security definer set search_path = public as $$
  select id from customers where user_id = auth.uid() and auth.uid() is not null
$$;

create or replace function public.has_workspace_access() returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_vendor() or exists (select 1 from customers where user_id = auth.uid() and auth.uid() is not null)
$$;

-- Called by the browser right after sign-in: links an invited customer row to
-- this account (by verified email) and reports the caller's role.
create or replace function public.claim_workspace_access()
returns table (role text, customer_id text, email text)
language plpgsql volatile security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_email text := public.jwt_email();
  v_cust text;
begin
  if v_uid is null then
    return query select 'none'::text, null::text, null::text;
    return;
  end if;
  insert into profiles (id, email) values (v_uid, v_email) on conflict (id) do update set email = excluded.email;
  update customers set user_id = v_uid, updated_at = now()
   where user_id is null and contact_email is not null and contact_email = v_email;
  select id into v_cust from customers where user_id = v_uid limit 1;
  if public.is_vendor() then
    return query select 'vendor'::text, v_cust, v_email;
  elsif v_cust is not null then
    return query select 'customer'::text, v_cust, v_email;
  else
    return query select 'none'::text, null::text, v_email;
  end if;
end;
$$;

-- ---------------------------------------------------------------- triggers
create or replace function public.requests_touch() returns trigger
language plpgsql as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    new.status_changed_at := now();
  end if;
  return new;
end;
$$;
drop trigger if exists requests_touch on public.requests;
create trigger requests_touch before update on public.requests for each row execute function public.requests_touch();

create or replace function public.requests_log_events() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into request_events (request_id, status, actor, created_at) values (new.id, 'submitted', 'Customer', new.submitted_at);
    if new.status <> 'submitted' then
      insert into request_events (request_id, status, actor, created_at)
      values (new.id, new.status, case when new.status = 'answered' then 'Verdict KB check' else 'Verdict engine' end, coalesce(new.scored_at, new.submitted_at));
    end if;
  elsif new.status is distinct from old.status then
    insert into request_events (request_id, status, actor, actor_id)
    values (new.id, new.status,
            case when public.is_vendor() then 'Vendor'
                 when new.status = 'answered' then 'Verdict KB check'
                 when new.status = 'under_review' then 'Verdict engine'
                 else 'System' end,
            auth.uid());
  end if;
  return null;
end;
$$;
drop trigger if exists requests_log_events on public.requests;
create trigger requests_log_events after insert or update of status on public.requests for each row execute function public.requests_log_events();

create or replace function public.customers_touch() returns trigger
language plpgsql as $$ begin new.updated_at := now(); return new; end; $$;
drop trigger if exists customers_touch on public.customers;
create trigger customers_touch before update on public.customers for each row execute function public.customers_touch();

-- New auth users get a profile and are linked to an invited customer row.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, display_name)
  values (new.id, lower(new.email), new.raw_user_meta_data ->> 'full_name')
  on conflict (id) do nothing;
  update customers set user_id = new.id where user_id is null and contact_email = lower(new.email);
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------- privileges + RLS
alter table public.request_sources  enable row level security;
alter table public.profiles         enable row level security;
alter table public.vendor_allowlist enable row level security;
alter table public.customers        enable row level security;
alter table public.requests         enable row level security;
alter table public.request_events   enable row level security;
alter table public.kb_documents     enable row level security;
alter table public.kb_chunks        enable row level security;

revoke all on public.request_sources, public.profiles, public.vendor_allowlist, public.customers,
              public.requests, public.request_events, public.kb_documents, public.kb_chunks from anon, authenticated;

grant select on public.request_sources, public.profiles, public.customers, public.requests,
                public.request_events, public.kb_documents, public.kb_chunks to authenticated;
-- Column-level: the only fields a browser may ever change.
grant update (status) on public.requests to authenticated;
grant update (tier) on public.customers to authenticated;
grant all on public.request_sources, public.profiles, public.vendor_allowlist, public.customers,
             public.requests, public.request_events, public.kb_documents, public.kb_chunks to service_role;

create policy "sources readable by workspace members" on public.request_sources for select to authenticated using (public.has_workspace_access());

create policy "own profile or vendor" on public.profiles for select to authenticated using (id = auth.uid() or public.is_vendor());

-- vendor_allowlist: no policies; only the service role and security-definer functions read it.

create policy "customers: own row or vendor" on public.customers for select to authenticated
  using (public.is_vendor() or user_id = auth.uid());
create policy "customers: vendors change tier" on public.customers for update to authenticated
  using (public.is_vendor()) with check (public.is_vendor());

create policy "requests: own or vendor" on public.requests for select to authenticated
  using (public.is_vendor() or customer_id in (select public.my_customer_ids()));
create policy "requests: vendors change status" on public.requests for update to authenticated
  using (public.is_vendor()) with check (public.is_vendor());

create policy "events: visible with their request" on public.request_events for select to authenticated
  using (public.is_vendor() or request_id in (select id from public.requests where customer_id in (select public.my_customer_ids())));

create policy "kb documents: workspace members" on public.kb_documents for select to authenticated using (public.has_workspace_access());
create policy "kb chunks: workspace members" on public.kb_chunks for select to authenticated using (public.has_workspace_access());

revoke all on function public.claim_workspace_access() from public, anon;
grant execute on function public.claim_workspace_access() to authenticated;
grant execute on function public.is_vendor(), public.my_customer_ids(), public.has_workspace_access(), public.jwt_email() to authenticated, service_role;

-- ---------------------------------------------------------------- realtime
do $$ begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.requests; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.request_events; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.customers; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.kb_documents; exception when duplicate_object then null; end;
  end if;
end $$;
