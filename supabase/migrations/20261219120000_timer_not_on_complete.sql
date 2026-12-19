-- Rohtrello: the 15-day rule no longer starts when a card is ticked complete
-- (owner, 2026-12-19). A complete (green) card is kept. The clock starts only
-- when the card enters the Done (Published) list, counted from that moment,
-- or when it is archived (counted from the archive time). The trash button on
-- a card still deletes it at once, with its files (app side, not here).

create or replace function private.card_timer() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_done boolean; v_reason text; v_start timestamptz;
begin
  select l.kind = 'done' into v_done from public.lists l where l.id = new.list_id;
  v_reason := case
    when new.archived_at is not null then 'archived'
    when coalesce(v_done, false) then 'done'
  end;
  if v_reason is null then
    new.done_at := null; new.expires_at := null; new.keep_count := 0; new.expiry_reason := null;
  elsif new.done_at is null then
    v_start := case when v_reason = 'archived' then least(coalesce(new.archived_at, now()), now()) else now() end;
    new.done_at := v_start;
    new.expires_at := v_start + interval '15 days';
    new.expiry_reason := v_reason;
  else
    new.expiry_reason := v_reason;   -- the clock keeps running from its first start
  end if;
  return new;
end;
$$;

-- Cards whose clock was started only by ticking them complete lose it now.
update public.cards set done_at = done_at where expiry_reason = 'complete';
