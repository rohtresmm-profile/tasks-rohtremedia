-- Rohtrello · phase 4.7 follow-up (owner request, 2026-12-01)
-- 1. Boards that have no custom fields yet get the default set (same as new
--    boards get from the app, src/lib/custom-fields.ts DEFAULT_FIELDS):
--    Thumbnail Instructions, Priority (Highest, High, Medium, Low, Lowest,
--    Not sure), Editor (member), Video Context, Intro Motion Graphics,
--    Level (Level 1 to 3). Boards that already have fields are not touched.
-- 2. Deleting a comment also deletes its "commented on this card" activity
--    line, so nothing about a deleted comment stays in the database.

-- ---------------------------------------------------------------- 1. default fields
do $seed$
declare
  b record;
  f uuid;
begin
  for b in select id from public.boards bd where not exists (select 1 from public.custom_fields cf where cf.board_id = bd.id) loop
    insert into public.custom_fields (board_id, name, type, position, show_on_front) values (b.id, 'Thumbnail Instructions', 'text', 0, false);

    insert into public.custom_fields (board_id, name, type, position, show_on_front) values (b.id, 'Priority', 'dropdown', 1, true) returning id into f;
    insert into public.custom_field_options (field_id, name, color, position) values
      (f, 'Highest', 'red', 0), (f, 'High', 'orange_dark', 1), (f, 'Medium', 'amber_dark', 2),
      (f, 'Low', 'teal', 3), (f, 'Lowest', 'blue', 4), (f, 'Not sure', 'slate_dark', 5);

    insert into public.custom_fields (board_id, name, type, position, show_on_front) values (b.id, 'Editor', 'member', 2, true);
    insert into public.custom_fields (board_id, name, type, position, show_on_front) values (b.id, 'Video Context', 'text', 3, false);
    insert into public.custom_fields (board_id, name, type, position, show_on_front) values (b.id, 'Intro Motion Graphics', 'text', 4, false);

    insert into public.custom_fields (board_id, name, type, position, show_on_front) values (b.id, 'Level', 'dropdown', 5, false) returning id into f;
    insert into public.custom_field_options (field_id, name, color, position) values
      (f, 'Level 1', 'teal_light', 0), (f, 'Level 2', 'teal', 1), (f, 'Level 3', 'teal_dark', 2);
  end loop;
end
$seed$;

-- ---------------------------------------------------------------- 2. comment activity follows the comment
create or replace function private.log_comment() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.log_card(new.card_id, 'card.comment', jsonb_build_object('comment', new.id));
  return null;
end;
$$;

create function private.unlog_comment() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.activity where card_id = old.card_id and action = 'card.comment' and data->>'comment' = old.id::text;
  return null;
end;
$$;
create trigger comments_unlog after delete on public.comments for each row execute function private.unlog_comment();
