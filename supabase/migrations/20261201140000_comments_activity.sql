-- Rohtrello · phase 4.7C: comments and card activity (owner request, 2026-12-01)
-- Additive only.
--
-- 1. comments: plain text (links allowed) on a card. Managers and editors
--    write; clients read. Only the author edits; the author or a manager
--    deletes. Deleted with the card (and so by the 15-day expiry).
-- 2. Card activity is written by the database itself (triggers), so every
--    change is logged once, whichever screen or (Phase 7) API made it:
--    titles, description, complete / reopen, archive / restore, due date,
--    render and published links, labels, members, checklists and items,
--    attachment links, scripts, files (Phase 5 uploads, Phase 6 expiry) and
--    custom field values (old and new value). Card created, moved and copied
--    stay logged by their SQL functions as before.
--    Logged: names, titles, hosts. Never a full link, file contents,
--    a description or a comment body.
--    Rows added to a card in the same transaction that created it (a copy)
--    are not logged one by one: the copy entry says it.
-- 3. comments and activity join Realtime so an open card updates live.

-- ---------------------------------------------------------------- 1. comments
create table public.comments (
  id         uuid primary key default gen_random_uuid(),
  card_id    uuid not null references public.cards (id) on delete cascade,
  author_id  uuid references public.profiles (id) on delete set null default auth.uid(),
  body       text not null check (char_length(btrim(body)) between 1 and 5000),
  created_at timestamptz not null default now(),
  edited_at  timestamptz
);
create index comments_card_idx on public.comments (card_id, created_at desc);

create function private.comment_touch() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.body is distinct from old.body then new.edited_at := now(); end if;
  return new;
end;
$$;
create trigger comments_touch before update on public.comments for each row execute function private.comment_touch();

alter table public.comments enable row level security;
revoke all on public.comments from anon;
grant select, insert, delete on public.comments to authenticated;
grant update (body) on public.comments to authenticated;
create policy comments_select on public.comments for select to authenticated
  using ((select private.can_read_board(private.card_board(card_id))));
create policy comments_insert on public.comments for insert to authenticated
  with check (author_id = (select auth.uid()) and (select private.can_edit_board(private.card_board(card_id))));
create policy comments_update on public.comments for update to authenticated
  using (author_id = (select auth.uid()) and (select private.can_read_board(private.card_board(card_id))))
  with check (author_id = (select auth.uid()));
create policy comments_delete on public.comments for delete to authenticated
  using (author_id = (select auth.uid()) or (select private.can_manage_board(private.card_board(card_id))));

-- ---------------------------------------------------------------- 2. helpers
-- Writes one card activity row as the signed-in person (null actor = the system,
-- for example the expiry job). Does nothing when the card is being deleted.
create function private.log_card(p_card uuid, p_action text, p_data jsonb default '{}'::jsonb)
returns void language plpgsql security definer set search_path = '' as $$
declare v_board uuid;
begin
  select board_id into v_board from public.cards where id = p_card;
  if v_board is null then return; end if;
  insert into public.activity (board_id, card_id, actor_id, action, data)
  values (v_board, p_card, (select auth.uid()), p_action, coalesce(p_data, '{}'::jsonb));
end;
$$;
revoke all on function private.log_card(uuid, text, jsonb) from public;

-- True while the card is being created (same transaction): copies are logged once, as a copy.
create function private.card_is_new(p_card uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select created_at = now() from public.cards where id = p_card), false);
$$;
revoke all on function private.card_is_new(uuid) from public;

create function private.url_host(p_url text)
returns text language sql immutable set search_path = '' as $$
  select coalesce(lower(substring(p_url from '^https?://(?:www\.)?([^/:?#]+)')), '');
$$;

create function private.chosen_title(p_a text, p_b text, p_c text, p_chosen public.option_abc)
returns text language sql immutable set search_path = '' as $$
  select left(coalesce(case p_chosen when 'b' then p_b when 'c' then p_c else p_a end, p_a, ''), 120);
$$;

-- ---------------------------------------------------------------- 2a. the card itself
create function private.log_card_update() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.board_id is distinct from old.board_id then return new; end if;   -- logged by move_card_to_board
  if (old.title_a, old.title_b, old.title_c, old.title_chosen) is distinct from (new.title_a, new.title_b, new.title_c, new.title_chosen) then
    perform private.log_card(new.id, 'card.titles', jsonb_build_object(
      'from', private.chosen_title(old.title_a, old.title_b, old.title_c, old.title_chosen),
      'to',   private.chosen_title(new.title_a, new.title_b, new.title_c, new.title_chosen)));
  end if;
  if old.description is distinct from new.description then
    perform private.log_card(new.id, 'card.description', '{}'::jsonb);
  end if;
  if (old.completed_at is null) <> (new.completed_at is null) then
    perform private.log_card(new.id, case when new.completed_at is null then 'card.reopen' else 'card.complete' end, '{}'::jsonb);
  end if;
  if (old.archived_at is null) <> (new.archived_at is null) then
    perform private.log_card(new.id, case when new.archived_at is null then 'card.restore' else 'card.archive' end, '{}'::jsonb);
  end if;
  if old.due_at is distinct from new.due_at then
    perform private.log_card(new.id, 'card.due', jsonb_build_object('due', coalesce(new.due_at::text, ''), 'from', coalesce(old.due_at::text, '')));
  end if;
  if old.final_render_url is distinct from new.final_render_url then
    perform private.log_card(new.id, 'card.render', jsonb_build_object('host', private.url_host(new.final_render_url)));
  end if;
  if old.published_url is distinct from new.published_url then
    perform private.log_card(new.id, 'card.published', jsonb_build_object('host', private.url_host(new.published_url)));
  end if;
  return new;
end;
$$;
create trigger cards_log_update after update on public.cards for each row execute function private.log_card_update();

-- ---------------------------------------------------------------- 2b. labels and members
create function private.log_card_label() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_card uuid; v_label uuid; v_name text; v_color text;
begin
  if tg_op = 'INSERT' then v_card := new.card_id; v_label := new.label_id; else v_card := old.card_id; v_label := old.label_id; end if;
  select name, color into v_name, v_color from public.board_labels where id = v_label;
  if v_color is null then return null; end if;                      -- the label itself was deleted
  if tg_op = 'INSERT' and private.card_is_new(v_card) then return null; end if;
  perform private.log_card(v_card, case when tg_op = 'INSERT' then 'card.label_add' else 'card.label_remove' end,
    jsonb_build_object('label', v_name, 'color', v_color));
  return null;
end;
$$;
create trigger card_labels_log after insert or delete on public.card_labels for each row execute function private.log_card_label();

create function private.log_card_member() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_card uuid; v_user uuid; v_name text;
begin
  if tg_op = 'INSERT' then v_card := new.card_id; v_user := new.user_id; else v_card := old.card_id; v_user := old.user_id; end if;
  if tg_op = 'INSERT' and private.card_is_new(v_card) then return null; end if;
  select coalesce(nullif(name, ''), split_part(email, '@', 1)) into v_name from public.profiles where id = v_user;
  perform private.log_card(v_card, case when tg_op = 'INSERT' then 'card.member_add' else 'card.member_remove' end,
    jsonb_build_object('member', coalesce(v_name, 'someone'), 'self', v_user = (select auth.uid())));
  return null;
end;
$$;
create trigger card_members_log after insert or delete on public.card_members for each row execute function private.log_card_member();

-- ---------------------------------------------------------------- 2c. checklists
create function private.log_checklist() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if private.card_is_new(new.card_id) then return null; end if;
  perform private.log_card(new.card_id, 'check.add', jsonb_build_object('checklist', left(new.title, 80)));
  return null;
end;
$$;
create trigger checklists_log after insert on public.checklists for each row execute function private.log_checklist();

create function private.log_checklist_item() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_card uuid; v_list text;
begin
  select card_id, title into v_card, v_list from public.checklists where id = new.checklist_id;
  if v_card is null then return null; end if;
  if tg_op = 'INSERT' then
    if private.card_is_new(v_card) then return null; end if;
    perform private.log_card(v_card, 'check.item_add', jsonb_build_object('item', left(new.text, 80), 'checklist', left(v_list, 80)));
  elsif old.done is distinct from new.done then
    perform private.log_card(v_card, case when new.done then 'check.item_done' else 'check.item_undone' end,
      jsonb_build_object('item', left(new.text, 80), 'checklist', left(v_list, 80)));
  end if;
  return null;
end;
$$;
create trigger checklist_items_log after insert or update of done on public.checklist_items for each row execute function private.log_checklist_item();

-- ---------------------------------------------------------------- 2d. attachment links, scripts, files
create function private.log_card_link() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_card uuid; v_title text; v_url text;
begin
  if tg_op = 'INSERT' then v_card := new.card_id; v_title := new.title; v_url := new.url; else v_card := old.card_id; v_title := old.title; v_url := old.url; end if;
  if tg_op = 'INSERT' and private.card_is_new(v_card) then return null; end if;
  perform private.log_card(v_card, case when tg_op = 'INSERT' then 'card.link_add' else 'card.link_remove' end,
    jsonb_build_object('title', left(coalesce(v_title, ''), 100), 'host', private.url_host(v_url)));
  return null;
end;
$$;
create trigger card_links_log after insert or delete on public.card_links for each row execute function private.log_card_link();

create function private.log_script() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_card uuid; v_file text;
begin
  if tg_op = 'INSERT' then v_card := new.card_id; v_file := new.file_name; else v_card := old.card_id; v_file := old.file_name; end if;
  if tg_op = 'INSERT' and private.card_is_new(v_card) then return null; end if;
  perform private.log_card(v_card, case when tg_op = 'INSERT' then 'card.script_add' else 'card.script_remove' end,
    jsonb_build_object('file', left(coalesce(nullif(v_file, ''), 'script'), 120)));
  return null;
end;
$$;
create trigger script_versions_log after insert or delete on public.script_versions for each row execute function private.log_script();

-- Files arrive in Phase 5; the 15-day rule (Phase 6) marks them deleted with reason 'expired'.
create function private.log_file() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform private.log_card(new.card_id, 'file.add', jsonb_build_object('slot', new.slot::text, 'file', left(new.file_name, 120)));
  elsif old.deleted_at is null and new.deleted_at is not null then
    perform private.log_card(new.card_id, case new.delete_reason when 'expired' then 'file.expired' when 'replaced' then 'file.replaced' else 'file.remove' end,
      jsonb_build_object('slot', new.slot::text, 'file', left(new.file_name, 120)));
  end if;
  return null;
end;
$$;
create trigger attachments_log after insert or update of deleted_at on public.attachments for each row execute function private.log_file();

-- ---------------------------------------------------------------- 2e. custom field values (old and new)
create function private.field_value_text(p_type text, p_text text, p_number numeric, p_date timestamptz, p_bool boolean, p_option uuid, p_member uuid)
returns text language sql stable security definer set search_path = '' as $$
  select left(case p_type
    when 'text'     then p_text
    when 'number'   then p_number::text
    when 'date'     then to_char(p_date at time zone 'Asia/Kolkata', 'Mon FMDD, YYYY FMHH12:MI AM')
    when 'checkbox' then case when p_bool then 'checked' else 'unchecked' end
    when 'dropdown' then (select name from public.custom_field_options where id = p_option)
    when 'member'   then (select coalesce(nullif(name, ''), split_part(email, '@', 1)) from public.profiles where id = p_member)
  end, 80);
$$;
revoke all on function private.field_value_text(text, text, numeric, timestamptz, boolean, uuid, uuid) from public;

create function private.log_field_value() returns trigger language plpgsql security definer set search_path = '' as $$
declare v_card uuid; v_field public.custom_fields; v_board uuid; v_from text; v_to text;
begin
  if tg_op = 'DELETE' then v_card := old.card_id; select * into v_field from public.custom_fields where id = old.field_id;
  else v_card := new.card_id; select * into v_field from public.custom_fields where id = new.field_id; end if;
  if v_field.id is null then return null; end if;                                   -- the field was deleted
  select board_id into v_board from public.cards where id = v_card;
  if v_board is distinct from v_field.board_id then return null; end if;            -- card moved to another board
  if tg_op <> 'INSERT' then
    v_from := private.field_value_text(v_field.type, old.value_text, old.value_number, old.value_date, old.value_bool, old.option_id, old.member_id);
    if tg_op = 'DELETE' and old.option_id is not null and v_from is null then return null; end if;   -- the option was deleted
  end if;
  if tg_op <> 'DELETE' then
    v_to := private.field_value_text(v_field.type, new.value_text, new.value_number, new.value_date, new.value_bool, new.option_id, new.member_id);
  end if;
  if v_from is not distinct from v_to then return null; end if;
  perform private.log_card(v_card, 'card.field', jsonb_build_object('field', v_field.name, 'type', v_field.type, 'from', coalesce(v_from, ''), 'to', coalesce(v_to, '')));
  return null;
end;
$$;
create trigger card_field_values_log after insert or update or delete on public.card_field_values for each row execute function private.log_field_value();

-- ---------------------------------------------------------------- 2f. comments (the text itself is never copied into activity)
create function private.log_comment() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform private.log_card(new.card_id, 'card.comment', '{}'::jsonb);
  return null;
end;
$$;
create trigger comments_log after insert on public.comments for each row execute function private.log_comment();

-- ---------------------------------------------------------------- 3. realtime
alter publication supabase_realtime add table public.comments, public.activity;
