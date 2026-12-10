-- Rohtrello · Phase 5 follow-up (2026-12-10).
--   1. Voice-over and copyright check hold many files (ElevenLabs gives one
--      audio file per short part; a video can need several copyright
--      screenshots). Only thumbnails A, B and C keep one current file each.
--      This also lets the Attachments section ('file') hold many files.
--   2. Voice-over accepts OGG, Opus, AAC and FLAC as well.
--   3. Copyright screenshots accept any common image format (JPG, PNG, WebP,
--      GIF, HEIC/HEIF, AVIF, BMP, TIFF), up to 20 MB each.
-- Ready to publish still needs at least one copyright screenshot (the check
-- in private.card_missing_row looks for any current one).

drop index if exists public.attachments_one_current_per_slot;
create unique index attachments_one_current_per_slot
  on public.attachments (card_id, slot)
  where is_current and deleted_at is null and slot in ('thumb_a', 'thumb_b', 'thumb_c');

alter table public.attachments drop constraint if exists attachments_check;
alter table public.attachments add constraint attachments_check check (
  case
    when slot::text in ('thumb_a', 'thumb_b', 'thumb_c')
      then mime in ('image/jpeg', 'image/png') and bytes <= 10 * 1024 * 1024
    when slot::text = 'copyright'
      then mime in ('image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif',
                    'image/avif', 'image/bmp', 'image/tiff') and bytes <= 20 * 1024 * 1024
    when slot::text = 'audio'
      then mime in ('audio/mpeg', 'audio/wav', 'audio/x-wav', 'audio/mp4', 'audio/x-m4a', 'audio/ogg',
                    'audio/opus', 'audio/aac', 'audio/flac') and bytes <= 30 * 1024 * 1024
    when slot::text = 'file'
      then mime !~ '^video/' and bytes <= 250 * 1024 * 1024
    else bytes <= 250 * 1024 * 1024
  end
);
