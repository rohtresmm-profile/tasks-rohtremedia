-- Members create their own boards (owner, 2026-12-17).
-- Rohtrello stays invite-only, but every invited person (not only admins) may
-- create boards for their own work. A member's new board is theirs to run:
-- they are added as its manager, so the normal rules let them set up lists,
-- labels and fields and share it. Admins keep creating boards the old way and
-- still see every board. Suspended people cannot create boards.
create or replace function public.create_own_board(p_name text, p_code text, p_client text, p_background text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_me uuid := (select auth.uid());
  v_id uuid;
begin
  if v_me is null or not exists (select 1 from public.profiles p where p.id = v_me and p.suspended_at is null) then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  insert into public.boards (name, code, client_name, background, created_by)
  values (p_name, p_code, coalesce(p_client, ''), p_background, v_me)
  returning id into v_id;
  insert into public.board_members (board_id, user_id, role)
  values (v_id, v_me, 'manager')
  on conflict (board_id, user_id) do nothing;
  return v_id;
end;
$$;

revoke all on function public.create_own_board(text, text, text, text) from public, anon;
grant execute on function public.create_own_board(text, text, text, text) to authenticated;
