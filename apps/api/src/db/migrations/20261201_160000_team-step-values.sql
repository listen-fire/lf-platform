CREATE TABLE automations.team_step_values (
    id uuid DEFAULT gen_random_uuid() NOT NULL,
    team_id uuid NOT NULL,
    keep boolean NOT NULL,
    days integer NOT NULL,
    changed_at timestamptz DEFAULT now() NOT NULL,
    changed_by uuid,
    CONSTRAINT team_step_values_days_check CHECK (days IN (7, 30, 90))
);

ALTER TABLE automations.team_step_values
    ADD CONSTRAINT team_step_values_pkey PRIMARY KEY (id);

CREATE UNIQUE INDEX team_step_values_team_id_key ON automations.team_step_values USING btree (team_id);

CREATE TRIGGER team_step_values_audit
    AFTER INSERT OR UPDATE OR DELETE ON automations.team_step_values
    FOR EACH ROW
    EXECUTE PROCEDURE automations.audit();
