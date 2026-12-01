-- Rohtrello · every deleted file record queues its stored file for removal (owner request, 2026-12-01).
-- Whatever deletes an attachment row (removing one file, deleting a card,
-- the 15-day rule, an expired list, deleting a board, or a cascade), its R2
-- key goes into storage_deletions in the same transaction. The Phase 5 worker
-- empties the queue, so a file never outlives its database row.

create function private.queue_file_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.storage_deletions (key, reason)
  values (old.storage_key, 'file record deleted')
  on conflict (key) do nothing;
  return null;
end;
$$;
revoke all on function private.queue_file_delete() from public;

create trigger attachments_queue_delete after delete on public.attachments
  for each row execute function private.queue_file_delete();
