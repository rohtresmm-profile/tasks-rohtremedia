-- Rohtrello · Phase 5: file uploads to Cloudflare R2 (2026-12-09).
-- The browser uploads straight to the private R2 bucket with a short-lived
-- signed link from the server; the server then checks the object and writes
-- the attachments row. This migration:
--   1. adds the 'file' slot: any file in the card's Attachments section
--      (images, audio, PDFs, documents; never video, which stays on Frame.io)
--   2. rewrites the type and size rule per slot
--   3. ties every storage key to its own card, so a row can never point at
--      another card's file
--   4. queues the stored file for removal when a file is replaced or removed
--      (deleted_at set), not only when the row itself is deleted
-- Slot rules compare slot::text so the new enum value is not used in the
-- same transaction that adds it.

alter type public.attach_slot add value if not exists 'file';

alter table public.attachments drop constraint if exists attachments_check;
alter table public.attachments add constraint attachments_check check (
  case
    when slot::text in ('thumb_a', 'thumb_b', 'thumb_c', 'copyright')
      then mime in ('image/jpeg', 'image/png') and bytes <= 10 * 1024 * 1024
    when slot::text = 'audio'
      then mime in ('audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/x-m4a') and bytes <= 30 * 1024 * 1024
    when slot::text = 'file'
      then mime !~ '^video/' and bytes <= 250 * 1024 * 1024
    else bytes <= 250 * 1024 * 1024
  end
);

-- boards/{board}/cards/{card}/{slot}/{random}.{ext}
alter table public.attachments add constraint attachments_key_card check (
  storage_key ~ ('^boards/[0-9a-f-]{36}/cards/' || card_id::text || '/[a-z_]+/[A-Za-z0-9_-]+(\.[a-z0-9]{1,8})?$')
);

-- Replaced or removed: the stored file goes into the removal queue at once.
create function private.queue_file_soft_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.deleted_at is null and new.deleted_at is not null then
    insert into public.storage_deletions (key, reason)
    values (new.storage_key, 'file ' || coalesce(new.delete_reason::text, 'removed'))
    on conflict (key) do nothing;
  end if;
  return null;
end;
$$;
revoke all on function private.queue_file_soft_delete() from public;

create trigger attachments_queue_soft_delete after update of deleted_at on public.attachments
  for each row execute function private.queue_file_soft_delete();
