SET search_path = automations, pg_catalog;

-- When the stored manifest was last read from the server. Rows typed by hand
-- stay null until they are refreshed.
ALTER TABLE remote_adapter
	ADD COLUMN manifest_fetched_at timestamp(3) without time zone;
