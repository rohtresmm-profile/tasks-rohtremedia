-- Delete a whole workspace with everything in it (owner, 2026-12-18).
-- Team workspaces only (RohTre Media and Personal stay). Its owner or an
-- admin types the workspace name to confirm. Every board in it is deleted
-- with its lists, cards, comments and activity; uploaded files are queued in
-- storage_deletions so the daily cleanup removes them from R2.
drop function if exists public.delete_workspace(uuid);

create or replace function public.delete_workspace(p_ws uuid, p_name text)
returns integer language plpgsql security definer set search_path = '' as $$
declare v_name text; v_boards integer;
begin
  select name into v_name from public.workspaces where id = p_ws and kind = 'team';
  if v_name is null then
    raise exception 'Only team workspaces can be deleted (RohTre Media and Personal stay).' using errcode = 'P0001';
  end if;
  if not (private.is_owner() or exists (
    select 1 from public.workspace_members where workspace_id = p_ws and user_id = (select auth.uid()) and role = 'owner')) then
    raise exception 'Only the workspace owner or an admin can delete it.' using errcode = '42501';
  end if;
  if lower(btrim(coalesce(p_name, ''))) <> lower(btrim(v_name)) then
    raise exception 'Type the workspace name "%" to confirm.', v_name using errcode = '22023';
  end if;

  insert into public.storage_deletions (key, reason)
    select a.storage_key, 'workspace deleted'
    from public.attachments a join public.cards c on c.id = a.card_id join public.boards b on b.id = c.board_id
    where b.workspace_id = p_ws
    on conflict (key) do nothing;
  select count(*) into v_boards from public.boards where workspace_id = p_ws;
  delete from public.cards where board_id in (select id from public.boards where workspace_id = p_ws);
  delete from public.boards where workspace_id = p_ws;
  delete from public.workspaces where id = p_ws;
  return v_boards;
end;
$$;
revoke all on function public.delete_workspace(uuid, text) from public, anon;
grant execute on function public.delete_workspace(uuid, text) to authenticated;
