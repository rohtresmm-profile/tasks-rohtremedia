-- Power-Ups: Disconnect Discord (2026-12-23). Deletes the board's Discord
-- webhook and switches the Power-Up off; connecting again needs a new link.
create function public.powerup_discord_remove(p_board uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_hook uuid;
begin
  if not private.can_manage_board(p_board) then
    raise exception 'Only board admins can change Power-Ups.' using errcode = '42501';
  end if;
  select webhook_id into v_hook from public.board_powerups where board_id = p_board and kind = 'discord';
  delete from public.webhooks where id = v_hook and format = 'discord';
  update public.board_powerups set enabled = false, webhook_id = null, settings = '{}'::jsonb,
         updated_by = (select auth.uid()), updated_at = now()
  where board_id = p_board and kind = 'discord';
  insert into public.activity (board_id, actor_id, action, data)
  values (p_board, (select auth.uid()), 'board.powerup', jsonb_build_object('kind', 'discord', 'on', false));
end;
$$;
revoke all on function public.powerup_discord_remove(uuid) from public, anon;
grant execute on function public.powerup_discord_remove(uuid) to authenticated;
