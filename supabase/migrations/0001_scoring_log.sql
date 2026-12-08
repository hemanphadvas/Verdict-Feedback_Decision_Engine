-- Verdict: scoring log + durable rate limits for /api/score and /api/requests.
-- Only the service role (used exclusively inside web/api/) touches this table.

create table if not exists public.scoring_log (
  id            bigint generated always as identity primary key,
  created_at    timestamptz not null default now(),
  -- sha256 of the caller's IP (Demo) or "user:<uuid>" (Live); never the raw IP
  subject_hash  text not null,
  kind          text not null check (kind in ('score', 'request', 'kb_embed')),
  input_hash    text,
  -- counted rows consume quota; refused attempts are logged with counted = false
  counted       boolean not null default true,
  outcome       text not null default 'pending'
                check (outcome in ('pending', 'scored', 'kb_covered', 'error', 'limited_ip', 'limited_daily')),
  result        jsonb,
  latency_ms    integer,
  model         text,
  criteria_hash text
);

create index if not exists scoring_log_subject_time on public.scoring_log (subject_hash, created_at desc) where counted;
create index if not exists scoring_log_time on public.scoring_log (created_at desc) where counted;
create index if not exists scoring_log_input on public.scoring_log (input_hash, created_at desc) where outcome in ('scored', 'kb_covered');

alter table public.scoring_log enable row level security;
-- No policies: anon and authenticated users can neither read nor write it.
revoke all on public.scoring_log from anon, authenticated;

-- Atomically check the per-subject hourly limit and the global daily cap
-- (UTC day), then record the attempt. A transaction-level advisory lock
-- serialises concurrent invocations so the limits cannot be raced past.
create or replace function public.consume_scoring_quota(
  p_subject_hash text,
  p_kind text,
  p_input_hash text,
  p_per_subject integer,
  p_daily_cap integer
) returns table (allowed boolean, reason text, log_id bigint, subject_used integer, daily_used integer)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_subject integer;
  v_daily integer;
  v_id bigint;
begin
  perform pg_advisory_xact_lock(hashtext('verdict.scoring_quota'));

  select count(*) into v_subject from scoring_log
   where subject_hash = p_subject_hash and counted and created_at > now() - interval '1 hour';
  select count(*) into v_daily from scoring_log
   where counted and created_at >= (date_trunc('day', now() at time zone 'utc') at time zone 'utc');

  if v_daily >= p_daily_cap then
    insert into scoring_log (subject_hash, kind, input_hash, counted, outcome)
    values (p_subject_hash, p_kind, p_input_hash, false, 'limited_daily');
    return query select false, 'daily_cap'::text, null::bigint, v_subject, v_daily;
    return;
  end if;

  if v_subject >= p_per_subject then
    insert into scoring_log (subject_hash, kind, input_hash, counted, outcome)
    values (p_subject_hash, p_kind, p_input_hash, false, 'limited_ip');
    return query select false, 'rate_limited'::text, null::bigint, v_subject, v_daily;
    return;
  end if;

  insert into scoring_log (subject_hash, kind, input_hash, counted, outcome)
  values (p_subject_hash, p_kind, p_input_hash, true, 'pending')
  returning id into v_id;
  return query select true, 'ok'::text, v_id, v_subject + 1, v_daily + 1;
end;
$$;

create or replace function public.finish_scoring(
  p_log_id bigint,
  p_outcome text,
  p_result jsonb,
  p_latency_ms integer,
  p_model text,
  p_criteria_hash text
) returns void
language sql
security definer
set search_path = public
as $$
  update scoring_log
     set outcome = p_outcome, result = p_result, latency_ms = p_latency_ms,
         model = p_model, criteria_hash = p_criteria_hash
   where id = p_log_id;
$$;

-- Most recent successful result for an identical input (see inputHash() in web/api/_lib/score-handler.ts).
create or replace function public.cached_scoring_result(p_input_hash text)
returns table (result jsonb, created_at timestamptz)
language sql
stable
security definer
set search_path = public
as $$
  select result, created_at from scoring_log
   where input_hash = p_input_hash and outcome in ('scored', 'kb_covered') and result is not null
   order by created_at desc
   limit 1;
$$;

revoke all on function public.consume_scoring_quota(text, text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.finish_scoring(bigint, text, jsonb, integer, text, text) from public, anon, authenticated;
revoke all on function public.cached_scoring_result(text) from public, anon, authenticated;
grant execute on function public.consume_scoring_quota(text, text, text, integer, integer) to service_role;
grant execute on function public.finish_scoring(bigint, text, jsonb, integer, text, text) to service_role;
grant execute on function public.cached_scoring_result(text) to service_role;
