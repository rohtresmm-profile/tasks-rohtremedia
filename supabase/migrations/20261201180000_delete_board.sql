-- Rohtrello · delete a board for good (owner request, 2026-12-01). Admins only.
-- The admin types the board code to confirm. Everything on the board goes:
-- its cards first (cards block their list from being deleted), then the board,
-- which takes its lists, labels, custom fields, members, invite link, stars,
-- visits and activity with it (on delete cascade). Stored files' keys are
-- queued in storage_deletions so the R2 objects are removed too.

create function public.delete_board(p_board uuid, p_code text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_code text;
begin
  if not private.is_owner() then
    raise exception 'Only admins can delete boards.' using errcode = '42501';
  end if;
  select code into v_code from public.boards where id = p_board;
  if v_code is null then raise exception 'That board no longer exists.' using errcode = 'P0002'; end if;
  if upper(btrim(coalesce(p_code, ''))) <> v_code then
    raise exception 'Type the board code % to confirm.', v_code using errcode = '22023';
  end if;
  insert into public.storage_deletions (key, reason)
    select a.storage_key, 'board deleted' from public.attachments a join public.cards c on c.id = a.card_id where c.board_id = p_board
    on conflict (key) do nothing;
  delete from public.cards where board_id = p_board;
  delete from public.boards where id = p_board;
end;
$$;
revoke all on function public.delete_board(uuid, text) from public, anon;
grant execute on function public.delete_board(uuid, text) to authenticated;
