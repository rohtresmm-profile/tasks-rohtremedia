-- Rohtrello · Phase 6 (rest): the daily email digest
--
-- Once a day /api/cron/digest emails each person what needs them: their
-- overdue cards, cards and checklist items due within 24 hours, unread
-- notifications, and (managers and admins) cards the 15-day rule deletes
-- within 3 days and cards finished yesterday. Nothing to report: no email.
-- profiles.digest_email: the person's own on/off switch (Settings >
--   Notifications). On by default; nothing is sent until an email service
--   key (RESEND_API_KEY) is set on the server.
-- profiles.digest_sent_on: the India-time day of the last digest, set by the
--   server only, so a repeated cron run never sends twice on one day.

alter table public.profiles add column digest_email boolean not null default true;
alter table public.profiles add column digest_sent_on date;

grant update (digest_email) on public.profiles to authenticated;   -- row stays limited by profiles_update_self
