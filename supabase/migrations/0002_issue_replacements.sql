-- Exact rewrite for an issue ("" deletes the quote), so "Apply suggestion" and
-- "approve once fixed" can be applied and verified by code.
alter table issues add column replacement text;
-- The quote comes from the previous version (removed text).
alter table issues add column quote_in_previous boolean not null default false;
