-- 1. Dates popup like Trello (owner, 2026-12-17): start date, recurring due
--    dates and due-date reminders on cards.
--    - start_at: optional start date (shown with the due date).
--    - due_repeat: never / daily / weekly / monthly / yearly. When a recurring
--      card's due time passes (and it is not finished), the due date (and the
--      start date, by the same step) moves on to the next time.
--    - due_reminder: minutes before the due time that card members get a
--      notification (0 = at the due time); null = no reminder. Existing cards
--      keep the old behaviour (one day before).
alter table public.cards add column start_at timestamptz;
alter table public.cards add column due_repeat text not null default 'never'
  check (due_repeat in ('never', 'daily', 'weekly', 'monthly', 'yearly'));
alter table public.cards add column due_reminder integer default 1440
  check (due_reminder is null or due_reminder in (0, 5, 10, 15, 60, 120, 1440, 2880));

create or replace function private.notify_due_soon() returns void language plpgsql security definer set search_path = '' as $$
declare r record; v_step interval; v_next timestamptz;
begin
  -- reminders: from (due - reminder) until one hour after the due time, once per due time
  for r in
    select c.id, c.board_id, c.due_at, m.user_id
    from public.cards c join public.card_members m on m.card_id = c.id
    where c.archived_at is null and c.done_at is null and c.completed_at is null
      and c.due_at is not null and c.due_reminder is not null
      and now() >= c.due_at - make_interval(mins => c.due_reminder)
      and now() < c.due_at + interval '1 hour'
  loop
    insert into public.notifications (user_id, board_id, card_id, kind, data, dedupe)
    values (r.user_id, r.board_id, r.id, 'due_soon', private.card_label(r.id) || jsonb_build_object('due', r.due_at),
            'due:' || r.id || ':' || extract(epoch from r.due_at)::bigint)
    on conflict (user_id, dedupe) do nothing;
  end loop;

  -- recurring: move a passed due date on to the next time (start date moves with it)
  for r in
    select c.id, c.due_at, c.due_repeat from public.cards c
    where c.due_repeat <> 'never' and c.due_at is not null and c.due_at <= now()
      and c.archived_at is null and c.done_at is null and c.completed_at is null
  loop
    v_step := case r.due_repeat when 'daily' then interval '1 day' when 'weekly' then interval '7 days'
                                when 'monthly' then interval '1 month' else interval '1 year' end;
    v_next := r.due_at;
    while v_next <= now() loop v_next := v_next + v_step; end loop;
    update public.cards set due_at = v_next, start_at = case when start_at is null then null else start_at + (v_next - r.due_at) end
    where id = r.id;
  end loop;

  delete from public.notifications where read_at is not null and read_at < now() - interval '60 days';
end;
$$;
revoke all on function private.notify_due_soon() from public;
-- every 5 minutes, so short reminders (5, 10, 15 minutes) arrive on time
select cron.unschedule('rohtrello-due-soon');
select cron.schedule('rohtrello-due-soon', '*/5 * * * *', $job$select private.notify_due_soon()$job$);

-- 2. Feature access per person (owner, 2026-12-17). Paid / AI features are off
--    for everyone except admins until an admin switches them on in
--    Admin > People. Everyone can still use Rohtrello for their own task
--    management. ai_access: AI titles and descriptions. dub_access: AI dubbing
--    (coming). Only the admin panel (service role) changes these.
alter table public.profiles add column ai_access boolean not null default false;
alter table public.profiles add column dub_access boolean not null default false;
