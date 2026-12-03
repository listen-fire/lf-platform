
SET search_path = automations, pg_catalog;

-- Each MCP server a team connects to becomes a record, and each MCP credential
-- points at its server. Today's MCP credentials are placed by the deploy step
-- `group_mcp_credentials`, since their addresses are encrypted.

CREATE TABLE mcp_server (
	id uuid DEFAULT gen_random_uuid() NOT NULL,
	team_id uuid NOT NULL,
	address text NOT NULL,
	created_by_user_id uuid,
	created_at timestamp(3) without time zone DEFAULT CURRENT_TIMESTAMP NOT NULL
);


ALTER TABLE external_service_credentials
	ADD COLUMN mcp_server_id uuid;

ALTER TABLE mcp_server
	ADD CONSTRAINT mcp_server_pkey PRIMARY KEY (id);

ALTER TABLE external_service_credentials
	ADD CONSTRAINT external_service_credentials_mcp_server_id_fkey FOREIGN KEY (mcp_server_id) REFERENCES automations.mcp_server(id) ON UPDATE CASCADE ON DELETE RESTRICT;

ALTER TABLE mcp_server
	ADD CONSTRAINT mcp_server_team_id_address_key UNIQUE (team_id, address);

CREATE TRIGGER mcp_server_audit
	AFTER INSERT OR UPDATE OR DELETE ON mcp_server
	FOR EACH ROW
	EXECUTE PROCEDURE automations.audit();
