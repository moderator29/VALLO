-- A PROFILE WITH A NUMBER OR "BANK" IN ITS BIO COULD NOT BE SAVED (2 December 2026).
--
-- private.scan_social_profile holds a bio or link that carries a ten digit
-- run or payment language and opens a risk alert. The alert's severity was
-- written as a CASE of text literals, which Postgres types as text, and
-- public.risk_alerts.severity is public.alert_severity, so the insert raised
-- 42804 and took the whole profile save down with it. The person saw "We
-- could not save your profile just then" on every try.
--
-- The only change from the live body (read with pg_get_functiondef on
-- 2 December 2026) is the cast to public.alert_severity. Safe to run twice.

create or replace function private.scan_social_profile()
 returns trigger
 language plpgsql
 security definer
 set search_path to 'public'
as $function$
declare
  keyword_pattern constant text := '(payment|transfer|pay me|account number|acct|bank)';
  haystack text;
  reason   text;
  v        record;
  hv       record;
begin
  if new.handle is not null and (tg_op = 'INSERT' or new.handle is distinct from old.handle) then
    hv := private.content_verdict(new.handle, 'abuse');
    if hv.verdict = 'hold' and not private.content_writer_is_member() then
      perform private.open_content_alert('high', 'Offensive handle',
        'A handle matched the objectionable content list (' || hv.category || ').',
        'social_profile', new.user_id::text);
    elsif hv.verdict = 'hold' then
      raise exception 'That handle uses words our content standards do not allow. Please choose another one.'
        using errcode = 'RM004';
    end if;
  end if;

  -- The bio is read when it changes. A bio a moderator has put back to LIVE
  -- is not re-held by an unrelated edit (a handle, a banner).
  if tg_op = 'UPDATE' and new.bio is not distinct from old.bio and new.link is not distinct from old.link then
    return new;
  end if;

  haystack := coalesce(new.bio, '') || ' ' || coalesce(new.link, '');
  v := private.content_verdict(haystack);

  if v.verdict = 'hold' then
    new.bio_status := 'HELD';
    perform private.open_content_alert('high', 'Social bio held for review',
      'A profile bio or link matched the objectionable content list (' || v.category || ') and was held before it became public.',
      'social_profile', new.user_id::text);
    return new;
  end if;

  if haystack ~ '\d{10}' then
    reason := 'account number';
  elsif haystack ~* keyword_pattern then
    reason := 'payment language';
  end if;

  if reason is not null then
    new.bio_status := 'HELD';
    insert into public.risk_alerts (severity, title, description, entity_type, entity_id)
    values (
      (case when reason = 'account number' then 'high' else 'medium' end)::public.alert_severity,
      'Social bio held for review',
      'A profile bio or link contained ' || reason || ' and was held before it became public.',
      'social_profile',
      new.user_id::text
    );
  elsif tg_op = 'UPDATE' and (new.bio is distinct from old.bio or new.link is distinct from old.link) then
    new.bio_status := 'LIVE';
    if v.verdict = 'flag' then
      perform private.open_content_alert('medium', 'Social bio flagged for a look',
        'A bio used a watched phrase ("' || v.matched || '"). It stayed up.',
        'social_profile', new.user_id::text);
    end if;
  end if;

  return new;
end;
$function$;
