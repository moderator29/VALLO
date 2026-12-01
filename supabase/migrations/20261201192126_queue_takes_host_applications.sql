-- A HOST APPLICATION CAN BE TAKEN FROM THE QUEUE (1 December 2026).
--
-- The admin queue now lists host applications (hotels, serviced apartments,
-- guest houses, resorts, shortlet operators and restaurants) as their own
-- kind, `business`, and its "Take it" opens /admin/businesses/<id>. The claim
-- doors only knew five kinds, so taking a host application answered
-- `invalid` and the operator stayed on the list. This teaches them a sixth.
--
-- Applied live on 1 December 2026. ADDITIVE. Every existing kind, claim, grant and caller is untouched:
--   1. queue_claims.kind accepts 'business' as well.
--   2. private.queue_scope maps 'business' to 'kyc_review', the scope the
--      businesses desk is opened with first (nav: kyc_review,
--      listing_approval, business_development). Admins pass staff_can anyway.
--   3. queue_take and queue_assign accept 'business'; queue_assign's notice
--      links straight to the application's own review screen.
--   4. A claim on a host application binds like the others: a decision
--      written by somebody other than the live claim holder is refused
--      (businesses_02_claim, the existing private.decision_respects_claim).
--
-- Bodies are the live ones of 1 December 2026 (read with
-- pg_get_functiondef), with 'business' added and nothing else changed.
-- Safe to run twice.

begin;

alter table public.queue_claims drop constraint if exists queue_claims_kind_check;
alter table public.queue_claims
  add constraint queue_claims_kind_check
  check (kind in ('listing', 'application', 'business', 'report', 'ticket', 'flag'));

create or replace function private.queue_scope(p_kind text)
 returns text
 language sql
 immutable
 set search_path to ''
as $function$
  select case p_kind
    when 'listing' then 'listing_approval'
    when 'application' then 'kyc_review'
    when 'business' then 'kyc_review'
    when 'report' then 'moderation'
    when 'flag' then 'moderation'
    when 'ticket' then 'support'
  end;
$function$;

create or replace function public.queue_take(p_kind text, p_item uuid, p_batch uuid default null::uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  actor uuid := (select auth.uid());
  c public.queue_claims%rowtype;
  v_had boolean;
begin
  if p_kind not in ('listing', 'application', 'business', 'report', 'ticket', 'flag') or p_item is null then
    return jsonb_build_object('status', 'invalid');
  end if;
  if actor is null or not private.staff_can(actor, private.queue_scope(p_kind)) then
    return jsonb_build_object('status', 'forbidden');
  end if;
  select * into c from public.queue_claims where kind = p_kind and item_id = p_item for update;
  v_had := found;
  if v_had and c.claimed_by <> actor and c.touched_at > now() - interval '30 minutes' then
    return jsonb_build_object('status', 'taken', 'by', c.claimed_by);
  end if;
  insert into public.queue_claims (kind, item_id, claimed_by, claimed_at, touched_at)
  values (p_kind, p_item, actor, now(), now())
  on conflict (kind, item_id) do update
    set claimed_by = excluded.claimed_by,
        claimed_at = case when public.queue_claims.claimed_by = excluded.claimed_by
                          then public.queue_claims.claimed_at else now() end,
        touched_at = now();
  if not v_had or c.claimed_by <> actor then
    insert into public.audit_log (actor_id, action, entity_type, entity_id, metadata)
    values (actor, 'queue.take', p_kind, p_item::text,
            jsonb_build_object('from', c.claimed_by, 'batch_id', p_batch));
  end if;
  return jsonb_build_object('status', 'ok');
end;
$function$;

create or replace function public.queue_assign(p_kind text, p_item uuid, p_to uuid, p_batch uuid default null::uuid)
 returns jsonb
 language plpgsql
 security definer
 set search_path to ''
as $function$
declare
  actor uuid := (select auth.uid());
  c public.queue_claims%rowtype;
begin
  if p_kind not in ('listing', 'application', 'business', 'report', 'ticket', 'flag') or p_item is null then
    return jsonb_build_object('status', 'invalid');
  end if;
  if actor is null or not private.staff_can(actor, private.queue_scope(p_kind)) then
    return jsonb_build_object('status', 'forbidden');
  end if;
  if p_to is null or not private.staff_can(p_to, private.queue_scope(p_kind)) then
    return jsonb_build_object('status', 'invalid');
  end if;
  select * into c from public.queue_claims where kind = p_kind and item_id = p_item for update;
  insert into public.queue_claims (kind, item_id, claimed_by, claimed_at, touched_at)
  values (p_kind, p_item, p_to, now(), now())
  on conflict (kind, item_id) do update
    set claimed_by = excluded.claimed_by, claimed_at = now(), touched_at = now();
  insert into public.audit_log (actor_id, action, entity_type, entity_id, metadata)
  values (actor, 'queue.assign', p_kind, p_item::text,
          jsonb_build_object('from', c.claimed_by, 'to', p_to, 'batch_id', p_batch));
  if p_to <> actor then
    perform private.notify(p_to, 'system'::public.notification_kind,
      'Work assigned to you',
      'A ' || case p_kind when 'listing' then 'listing' when 'application' then 'verification'
                          when 'business' then 'host application'
                          when 'report' then 'report' when 'ticket' then 'support ticket'
                          else 'message flag' end || ' was assigned to you. It is yours for the next 30 minutes.',
      case p_kind when 'listing' then '/admin/listings/' || p_item::text
                  when 'application' then '/admin/agents'
                  when 'business' then '/admin/businesses/' || p_item::text
                  when 'report' then '/admin/queue?tab=reports'
                  when 'ticket' then '/admin/support?ticket=' || p_item::text
                  else '/admin/queue?tab=flags' end);
  end if;
  return jsonb_build_object('status', 'ok');
end;
$function$;

drop trigger if exists businesses_02_claim on public.businesses;
create trigger businesses_02_claim before update of reviewer_id, reviewed_at on public.businesses
  for each row execute function private.decision_respects_claim('business', 'reviewer_id', 'id', 'reviewed_at');

commit;
