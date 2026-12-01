CREATE TABLE automations.run_step_values (
    team_id uuid NOT NULL,
    run_id uuid NOT NULL,
    values_key uuid NOT NULL,
    "values" jsonb NOT NULL,
    recorded_at timestamptz NOT NULL,
    CONSTRAINT run_step_values_pkey PRIMARY KEY (run_id, values_key),
    CONSTRAINT run_step_values_run_id_fkey FOREIGN KEY (run_id) REFERENCES automations.trigger_run(id) ON DELETE CASCADE
);

CREATE INDEX run_step_values_team_recorded_idx ON automations.run_step_values USING btree (team_id, recorded_at);

CREATE INDEX movement_version_team_content_hash_idx ON automations.movement_version USING btree (team_id, content_hash);
