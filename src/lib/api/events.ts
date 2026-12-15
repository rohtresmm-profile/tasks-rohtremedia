// Phase 7: webhook events an admin can pick (the database allows the same list,
// see supabase/migrations/20261215100000_api_webhooks.sql).
export const WEBHOOK_EVENTS = [
  ["card.created", "Card created"],
  ["card.moved", "Card moved to another list"],
  ["card.ready_to_publish", "Card entered Ready to publish"],
  ["card.completed", "Card marked complete"],
  ["card.published", "YouTube link added (published)"],
  ["card.expiring", "Card deleted by the 15-day rule within 3 days"],
  ["card.expired", "Card deleted by the 15-day rule"],
  ["card.deleted", "Card deleted by a person"],
] as const;
