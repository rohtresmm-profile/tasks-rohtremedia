-- Rohtrello · phase 4.7B: custom fields (owner request, 2026-12-01)
-- Additive only.
--
-- custom_fields          one row per field of a board (shown on every card of it)
-- custom_field_options   the choices of a dropdown field (name + label colour)
-- card_field_values      one row per card and field that has a value (typed
--                        columns: exactly the one that fits the field type)
--
-- Who may do what (checked here, not only in the app):
--   managers (and admins) add, rename, reorder and delete fields and options;
--   managers and editors set values on cards; clients read only.
-- Values are small text and go with their card (on delete cascade), so the
-- 15-day expiry removes them together with the card. Fields never touch media.
-- Filtering by field values later: index on (field_id, option_id / member_id).

-- ---------------------------------------------------------------- fields
create table public.custom_fields (
  id            uuid primary key default gen_random_uuid(),
  board_id      uuid not null references public.boards (id) on delete cascade,
  name          text not null check (char_length(btrim(name)) between 1 and 60),
  type          text not null check (type in ('text', 'dropdown', 'member', 'date', 'checkbox', 'number')),
  position      int  not null default 0,
  show_on_front boolean not null default false,
  required      boolean not null default false,
  created_at    timestamptz not null default now()
);
create index custom_fields_board_idx on public.custom_fields (board_id, position);

create function private.field_board(p_field uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select board_id from public.custom_fields where id = p_field;
$$;
revoke all on function private.field_board(uuid) from public;
grant execute on function private.field_board(uuid) to authenticated;

alter table public.custom_fields enable row level security;
revoke all on public.custom_fields from anon;
grant select, insert, delete on public.custom_fields to authenticated;
grant update (name, position, show_on_front, required) on public.custom_fields to authenticated;   -- the type never changes
create policy custom_fields_select on public.custom_fields for select to authenticated using ((select private.can_read_board(board_id)));
create policy custom_fields_insert on public.custom_fields for insert to authenticated with check ((select private.can_manage_board(board_id)));
create policy custom_fields_update on public.custom_fields for update to authenticated
  using ((select private.can_manage_board(board_id))) with check ((select private.can_manage_board(board_id)));
create policy custom_fields_delete on public.custom_fields for delete to authenticated using ((select private.can_manage_board(board_id)));

-- ---------------------------------------------------------------- dropdown options
create table public.custom_field_options (
  id         uuid primary key default gen_random_uuid(),
  field_id   uuid not null references public.custom_fields (id) on delete cascade,
  name       text not null check (char_length(btrim(name)) between 1 and 60),
  color      text not null default 'none' check (color in (
    'green_dark', 'green', 'green_light', 'amber_dark', 'amber', 'amber_light',
    'orange_dark', 'orange', 'orange_light', 'red_dark', 'red', 'red_light',
    'violet_dark', 'violet', 'violet_light', 'blue_dark', 'blue', 'blue_light',
    'teal_dark', 'teal', 'teal_light', 'lime_dark', 'lime', 'lime_light',
    'pink_dark', 'pink', 'pink_light', 'slate_dark', 'slate', 'slate_light', 'none')),
  position   int not null default 0
);
create index custom_field_options_field_idx on public.custom_field_options (field_id, position);

create function private.option_field(p_option uuid)
returns uuid language sql stable security definer set search_path = '' as $$
  select field_id from public.custom_field_options where id = p_option;
$$;
revoke all on function private.option_field(uuid) from public;
grant execute on function private.option_field(uuid) to authenticated;

-- Options only on dropdown fields.
create function private.check_option() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select type from public.custom_fields where id = new.field_id) <> 'dropdown' then
    raise exception 'Only dropdown fields have options.' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger custom_field_options_check before insert or update of field_id on public.custom_field_options
  for each row execute function private.check_option();

alter table public.custom_field_options enable row level security;
revoke all on public.custom_field_options from anon;
grant select, insert, delete on public.custom_field_options to authenticated;
grant update (name, color, position) on public.custom_field_options to authenticated;
create policy custom_field_options_select on public.custom_field_options for select to authenticated
  using ((select private.can_read_board(private.field_board(field_id))));
create policy custom_field_options_insert on public.custom_field_options for insert to authenticated
  with check ((select private.can_manage_board(private.field_board(field_id))));
create policy custom_field_options_update on public.custom_field_options for update to authenticated
  using ((select private.can_manage_board(private.field_board(field_id))))
  with check ((select private.can_manage_board(private.field_board(field_id))));
create policy custom_field_options_delete on public.custom_field_options for delete to authenticated
  using ((select private.can_manage_board(private.field_board(field_id))));

-- ---------------------------------------------------------------- values on cards
create table public.card_field_values (
  card_id      uuid not null references public.cards (id) on delete cascade,
  field_id     uuid not null references public.custom_fields (id) on delete cascade,
  value_text   text check (value_text is null or char_length(value_text) between 1 and 1000),
  value_number numeric check (value_number is null or abs(value_number) < 1e12),
  value_date   timestamptz,
  value_bool   boolean,
  option_id    uuid references public.custom_field_options (id) on delete cascade,   -- deleting an option clears it on cards
  member_id    uuid references public.profiles (id) on delete cascade,
  updated_by   uuid references public.profiles (id) on delete set null,
  updated_at   timestamptz not null default now(),
  primary key (card_id, field_id),
  -- exactly one value column is filled
  check (num_nonnulls(value_text, value_number, value_date, value_bool, option_id, member_id) = 1)
);
create index card_field_values_field_idx on public.card_field_values (field_id);
create index card_field_values_option_idx on public.card_field_values (option_id) where option_id is not null;
create index card_field_values_member_idx on public.card_field_values (member_id) where member_id is not null;

-- The value must fit the field: same board as the card, the right column for
-- the type, an option of this field, a person who is on the board.
create function private.check_field_value() returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_field public.custom_fields;
  v_board uuid;
begin
  select * into v_field from public.custom_fields where id = new.field_id;
  select board_id into v_board from public.cards where id = new.card_id;
  if v_field.board_id is distinct from v_board then
    raise exception 'That field belongs to another board.' using errcode = '23514';
  end if;
  if (v_field.type = 'text'     and new.value_text   is null)
  or (v_field.type = 'number'   and new.value_number is null)
  or (v_field.type = 'date'     and new.value_date   is null)
  or (v_field.type = 'checkbox' and new.value_bool   is null)
  or (v_field.type = 'dropdown' and new.option_id    is null)
  or (v_field.type = 'member'   and new.member_id    is null) then
    raise exception 'That value does not fit a % field.', v_field.type using errcode = '23514';
  end if;
  if new.option_id is not null and private.option_field(new.option_id) is distinct from new.field_id then
    raise exception 'That choice belongs to another field.' using errcode = '23514';
  end if;
  if new.member_id is not null and not private.can_be_on_board(v_board, new.member_id) then
    raise exception 'Only people on this board can be picked.' using errcode = '23514';
  end if;
  new.updated_by := (select auth.uid());
  new.updated_at := now();
  return new;
end;
$$;
create trigger card_field_values_check before insert or update on public.card_field_values
  for each row execute function private.check_field_value();

alter table public.card_field_values enable row level security;
revoke all on public.card_field_values from anon;
grant select, insert, update, delete on public.card_field_values to authenticated;
create policy card_field_values_select on public.card_field_values for select to authenticated
  using ((select private.can_read_board(private.card_board(card_id))));
create policy card_field_values_insert on public.card_field_values for insert to authenticated
  with check ((select private.can_edit_board(private.card_board(card_id))) and private.field_board(field_id) = private.card_board(card_id));
create policy card_field_values_update on public.card_field_values for update to authenticated
  using ((select private.can_edit_board(private.card_board(card_id))))
  with check ((select private.can_edit_board(private.card_board(card_id))) and private.field_board(field_id) = private.card_board(card_id));
create policy card_field_values_delete on public.card_field_values for delete to authenticated
  using ((select private.can_edit_board(private.card_board(card_id))));

-- ---------------------------------------------------------------- moving a card to another board
-- Its values belong to the old board's fields, so they go (like its labels).
create function private.drop_values_on_board_change() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  delete from public.card_field_values where card_id = new.id;
  return new;
end;
$$;
create trigger cards_drop_field_values after update of board_id on public.cards
  for each row when (old.board_id is distinct from new.board_id) execute function private.drop_values_on_board_change();

alter publication supabase_realtime add table public.custom_fields, public.custom_field_options, public.card_field_values;
