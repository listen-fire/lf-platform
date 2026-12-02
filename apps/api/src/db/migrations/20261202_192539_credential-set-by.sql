
SET search_path = automations, pg_catalog;

ALTER TABLE external_service_credentials
	ADD COLUMN set_by_user_id uuid,
	ADD COLUMN set_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL;


-- Existing rows: the creator set it, at the last time anything wrote it.
UPDATE external_service_credentials
   SET set_by_user_id = user_id,
       set_at = coalesce(updated_at, created_at);
