
SET search_path = automations, pg_catalog;

ALTER TABLE external_service_credentials
	ADD COLUMN set_by_user_id uuid,
	ADD COLUMN set_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL;


-- Existing rows: the creator set it, when they created it. Not updated_at:
-- background token refreshes move that, so it would date every sign-in today.
UPDATE external_service_credentials
   SET set_by_user_id = user_id,
       set_at = created_at;
