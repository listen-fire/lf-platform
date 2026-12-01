CREATE TABLE automations.run_written_record (
    team_id uuid NOT NULL,
    run_id text NOT NULL,
    adapter text NOT NULL,
    record_type text NOT NULL,
    external_id text NOT NULL,
    at timestamptz NOT NULL,
    PRIMARY KEY (team_id, run_id, adapter, record_type, external_id)
);
CREATE INDEX run_written_record_record_idx ON automations.run_written_record (team_id, adapter, record_type, external_id, at);
