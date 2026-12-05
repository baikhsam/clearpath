-- ClearPath Review schema.
-- All access goes through server code with the secret key. RLS is on with no
-- policies, so the public (anon) key can read or write nothing.

create table ads (
  id bigint generated always as identity primary key,
  title text not null,
  product text not null check (product in ('personal_loan', 'credit_card', 'mortgage')),
  channel text not null check (channel in ('display_banner', 'email', 'search_ad', 'social_post', 'affiliate_article')),
  submitter_name text not null,
  submitter_org text not null,
  submitter_kind text not null check (submitter_kind in ('marketing', 'affiliate')),
  -- An affiliate adaptation points at the approved ad it came from.
  source_ad_id bigint references ads (id),
  status text not null default 'in_review' check (status in ('in_review', 'sent_back', 'approved')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index ads_source_ad_id_idx on ads (source_ad_id);
create index ads_status_idx on ads (status, updated_at);

-- One row per submitted version. Never edited after insert.
create table versions (
  id bigint generated always as identity primary key,
  ad_id bigint not null references ads (id),
  number int not null check (number > 0),
  -- Ordered fields, e.g. [{"name":"headline","label":"Headline","text":"..."}]
  fields jsonb not null check (jsonb_typeof(fields) = 'array'),
  -- sha256 of product + channel + fields. Approvals are tied to it.
  content_hash text not null,
  submitted_by text not null,
  note text,
  submitted_at timestamptz not null default now(),
  unique (ad_id, number)
);
create index versions_content_hash_idx on versions (content_hash);

-- One automated check run per version (rule checks + AI judgment).
create table checks (
  id bigint generated always as identity primary key,
  version_id bigint not null references versions (id),
  status text not null default 'running' check (status in ('running', 'done', 'failed')),
  model text,
  rules_checked int,
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index checks_version_id_idx on checks (version_id);

-- Issues found on a version. Reviewer decisions update review_status.
create table issues (
  id bigint generated always as identity primary key,
  version_id bigint not null references versions (id),
  check_id bigint references checks (id),
  rule_id text not null,
  source text not null check (source in ('rule', 'ai', 'reviewer')),
  severity text not null check (severity in ('must_fix', 'should_fix', 'note')),
  title text not null,
  explanation text not null,
  field text,
  quote text,
  suggestion text,
  citation text,
  review_status text not null default 'open' check (review_status in ('open', 'dismissed')),
  reviewer_note text,
  created_at timestamptz not null default now()
);
create index issues_version_id_idx on issues (version_id);
create index issues_check_id_idx on issues (check_id);

-- Approvals are tied to the exact text. Code may only auto-approve an exact
-- copy of text a person already approved.
create table approvals (
  id bigint generated always as identity primary key,
  ad_id bigint not null references ads (id),
  version_id bigint not null references versions (id),
  content_hash text not null,
  kind text not null check (kind in ('person', 'exact_reuse', 'approved_once_fixed')),
  approved_by text not null check (
    length(trim(approved_by)) > 0
    and lower(trim(approved_by)) not in ('ai', 'agent', 'claude', 'system', 'bot', 'automation')
  ),
  reason text,
  created_at timestamptz not null default now()
);
create index approvals_ad_id_idx on approvals (ad_id);
create index approvals_version_id_idx on approvals (version_id);
create index approvals_content_hash_idx on approvals (content_hash);

-- Append-only history of everything that happened to an ad.
create table events (
  id bigint generated always as identity primary key,
  ad_id bigint not null references ads (id),
  version_id bigint references versions (id),
  actor_name text not null,
  actor_role text not null check (actor_role in ('reviewer', 'submitter', 'system')),
  type text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index events_ad_id_idx on events (ad_id, created_at);
create index events_version_id_idx on events (version_id);

-- Versions, approvals and events can be added to, never changed or deleted.
create function forbid_change() returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception '% rows cannot be changed or deleted', tg_table_name;
end;
$$;

create trigger versions_immutable before update or delete on versions
  for each row execute function forbid_change();
create trigger approvals_immutable before update or delete on approvals
  for each row execute function forbid_change();
create trigger events_immutable before update or delete on events
  for each row execute function forbid_change();

-- Reset the demo. TRUNCATE skips row triggers, so history stays protected from
-- ordinary updates and deletes. Only the server's secret-key role may call it.
create function reset_demo() returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  truncate table public.events, public.approvals, public.issues, public.checks, public.versions, public.ads restart identity cascade;
end;
$$;
revoke all on function reset_demo() from public, anon, authenticated;
grant execute on function reset_demo() to service_role;

alter table ads enable row level security;
alter table versions enable row level security;
alter table checks enable row level security;
alter table issues enable row level security;
alter table approvals enable row level security;
alter table events enable row level security;
