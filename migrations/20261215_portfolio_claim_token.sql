alter table portfolio_event_outbox add column if not exists claim_token uuid;
