-- Saves a new ad and its first version in one transaction, so there's never an ad
-- without a version (which the queue can't show). Either both rows are saved or neither is.
create function create_ad(p_ad jsonb, p_version jsonb) returns jsonb
language plpgsql
set search_path = public
as $$
declare
  a ads;
  v versions;
begin
  insert into ads (title, product, channel, submitter_name, submitter_org, submitter_kind, source_ad_id, created_at, updated_at)
  values (
    p_ad->>'title', p_ad->>'product', p_ad->>'channel',
    p_ad->>'submitter_name', p_ad->>'submitter_org', p_ad->>'submitter_kind',
    (p_ad->>'source_ad_id')::bigint,
    coalesce((p_ad->>'created_at')::timestamptz, now()),
    coalesce((p_ad->>'updated_at')::timestamptz, now())
  )
  returning * into a;

  insert into versions (ad_id, number, fields, content_hash, submitted_by, note, submitted_at)
  values (
    a.id, 1, p_version->'fields', p_version->>'content_hash',
    p_version->>'submitted_by', p_version->>'note',
    coalesce((p_version->>'submitted_at')::timestamptz, now())
  )
  returning * into v;

  return jsonb_build_object('ad', to_jsonb(a), 'version', to_jsonb(v));
end
$$;

revoke all on function create_ad(jsonb, jsonb) from public, anon, authenticated;
grant execute on function create_ad(jsonb, jsonb) to service_role;
